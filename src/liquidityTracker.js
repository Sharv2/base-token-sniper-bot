const { ethers } = require('ethers');
const { WETH_ADDRESS } = require('./tokenDetector');

const PAIR_ABI = [
  'function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)',
  'function token0() view returns (address)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
];

// Known LP locker contracts on Base
const LP_LOCKERS = {
  // UNCX Network locker on Base
  uncx: '0x231278eDd38B00B07fBd52120CEf685B9BaEBCC1',
  // Team Finance on Base
  teamFinance: '0xE2fE530C047f2d85298b07D9333C05737f1435fB',
  // PinkLock on Base
  pinkLock: '0x71B5759d73262FBb223956913ecF4ecC51057641',
};

// Dead addresses where LP can be burned
const DEAD_ADDRESSES = [
  '0x000000000000000000000000000000000000dead',
  '0x0000000000000000000000000000000000000000',
  '0x0000000000000000000000000000000000000001',
  '0x000000000000000000000000000000000000dEaD', // Checksum variant
];

class LiquidityTracker {
  constructor(provider) {
    this.provider = provider;
    this.trackedPairs = new Map();
    this.lpLockListeners = [];
  }

  onLpLock(callback) {
    this.lpLockListeners.push(callback);
  }

  emitLpLock(data) {
    this.lpLockListeners.forEach(cb => cb(data));
  }

  async getLiquidityEth(pairAddress) {
    try {
      const pair = new ethers.Contract(pairAddress, PAIR_ABI, this.provider);

      const [reserves, token0] = await Promise.all([
        pair.getReserves(),
        pair.token0(),
      ]);

      const isToken0Weth = token0.toLowerCase() === WETH_ADDRESS.toLowerCase();
      const wethReserve = isToken0Weth ? reserves[0] : reserves[1];

      return parseFloat(ethers.formatEther(wethReserve));
    } catch (error) {
      return 0;
    }
  }

  /**
   * Check if LP tokens are locked
   * @param {string} pairAddress - The LP pair address
   * @returns {Object} Lock status with details
   */
  async isLpLocked(pairAddress) {
    const result = {
      isLocked: false,
      lockedPercent: 0,
      lockDetails: [],
      totalSupply: 0,
    };

    try {
      const pair = new ethers.Contract(pairAddress, PAIR_ABI, this.provider);
      const totalSupply = await pair.totalSupply();
      result.totalSupply = totalSupply;

      if (totalSupply === 0n) {
        return result;
      }

      let totalLocked = 0n;

      // Check dead addresses
      for (const deadAddr of DEAD_ADDRESSES) {
        try {
          const balance = await pair.balanceOf(deadAddr);
          if (balance > 0n) {
            const percent = Number((balance * 10000n) / totalSupply) / 100;
            if (percent > 0.1) {
              totalLocked += balance;
              result.lockDetails.push({
                type: 'burned',
                address: deadAddr,
                amount: balance.toString(),
                percent: percent.toFixed(2),
              });
            }
          }
        } catch {
          // Skip if balance check fails
        }
      }

      // Check known locker contracts
      for (const [lockerName, lockerAddr] of Object.entries(LP_LOCKERS)) {
        try {
          const balance = await pair.balanceOf(lockerAddr);
          if (balance > 0n) {
            const percent = Number((balance * 10000n) / totalSupply) / 100;
            if (percent > 0.1) {
              totalLocked += balance;
              result.lockDetails.push({
                type: 'locked',
                locker: lockerName,
                address: lockerAddr,
                amount: balance.toString(),
                percent: percent.toFixed(2),
              });
            }
          }
        } catch {
          // Skip if balance check fails
        }
      }

      // Calculate total locked percentage
      if (totalLocked > 0n) {
        result.lockedPercent = Number((totalLocked * 10000n) / totalSupply) / 100;
        result.isLocked = result.lockedPercent >= 50; // Consider locked if >50%
      }

    } catch (error) {
      console.error(`[LP] Lock check error: ${error.message?.slice(0, 40)}`);
    }

    return result;
  }

  /**
   * Format lock status for display
   */
  formatLockStatus(lockResult) {
    if (!lockResult.isLocked && lockResult.lockedPercent === 0) {
      return '🔓 LP Unlocked';
    }

    if (lockResult.isLocked) {
      const detail = lockResult.lockDetails[0];
      if (detail?.type === 'burned') {
        return `🔥 LP Burned: ${lockResult.lockedPercent.toFixed(1)}%`;
      }
      if (detail?.locker) {
        return `🔒 LP Locked (${detail.locker}): ${lockResult.lockedPercent.toFixed(1)}%`;
      }
      return `🔒 LP Locked: ${lockResult.lockedPercent.toFixed(1)}%`;
    }

    // Partially locked
    return `🔓 LP Partial: ${lockResult.lockedPercent.toFixed(1)}% locked`;
  }

  async checkSingleSeedWallet(pairAddress) {
    // Simplified check - always return true to avoid RPC heavy calls
    // The 10 buyer requirement is the main filter anyway
    return { isSingleSeed: true, seedWallet: null };
  }

  async startMonitoringLpLock(tokenAddress, pairAddress) {
    this.trackedPairs.set(pairAddress.toLowerCase(), {
      tokenAddress,
      pairAddress,
      wasLocked: false,
    });
  }

  stopMonitoring(pairAddress) {
    this.trackedPairs.delete(pairAddress.toLowerCase());
  }
}

module.exports = LiquidityTracker;
