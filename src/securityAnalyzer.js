const { ethers } = require('ethers');

// Common honeypot function signatures
const HONEYPOT_SIGNATURES = {
  // Blacklist functions
  blacklist: ['blacklist', 'addToBlacklist', 'setBlacklist', 'blacklistAddress', 'isBlacklisted'],
  // Fee manipulation
  fees: ['setFee', 'setTaxFee', 'setLiquidityFee', 'setBuyFee', 'setSellFee', 'setTransferFee'],
  // Trading controls
  trading: ['setTrading', 'enableTrading', 'disableTrading', 'pauseTrading', 'setTradingEnabled'],
  // Max limits
  limits: ['setMaxTx', 'setMaxWallet', 'setMaxSell', 'setMaxBuy', 'setMaxTransactionAmount'],
  // Mint functions (supply manipulation)
  mint: ['mint', '_mint', 'mintTokens'],
  // Owner-only sell
  ownerOnly: ['excludeFromFee', 'excludeFromReward', 'setExcludedFromFee'],
};

// BaseScan API for contract verification
const BASESCAN_API = 'https://api.basescan.org/api';

class SecurityAnalyzer {
  constructor(provider, basescanApiKey = null) {
    this.provider = provider;
    this.basescanApiKey = basescanApiKey || process.env.BASESCAN_API_KEY || '';
  }

  /**
   * Analyze a token contract for honeypot indicators
   * @param {string} tokenAddress - The token contract address
   * @returns {Object} Risk assessment with flags and warnings
   */
  async analyzeToken(tokenAddress) {
    const result = {
      address: tokenAddress,
      isVerified: false,
      honeypotRisk: 'unknown',
      warnings: [],
      flags: {
        hasBlacklist: false,
        hasFeeManipulation: false,
        hasTradingControls: false,
        hasMaxLimits: false,
        hasMintFunction: false,
        hasOwnerPrivileges: false,
      },
      contractInfo: null,
    };

    try {
      // Check contract verification status
      const verificationResult = await this.checkVerification(tokenAddress);
      result.isVerified = verificationResult.isVerified;
      result.contractInfo = verificationResult;

      if (verificationResult.isVerified && verificationResult.sourceCode) {
        // Analyze source code for honeypot patterns
        const codeAnalysis = this.analyzeSourceCode(verificationResult.sourceCode);
        result.flags = codeAnalysis.flags;
        result.warnings = codeAnalysis.warnings;
      } else {
        // If not verified, try to analyze bytecode for known patterns
        const bytecodeAnalysis = await this.analyzeBytecode(tokenAddress);
        result.flags = { ...result.flags, ...bytecodeAnalysis.flags };
        result.warnings.push(...bytecodeAnalysis.warnings);

        if (!result.isVerified) {
          result.warnings.push('Contract source code not verified on BaseScan');
        }
      }

      // Calculate overall risk level
      result.honeypotRisk = this.calculateRiskLevel(result.flags, result.warnings);

    } catch (error) {
      result.warnings.push(`Analysis error: ${error.message?.slice(0, 50)}`);
      result.honeypotRisk = 'unknown';
    }

    return result;
  }

  /**
   * Check if contract is verified on BaseScan
   */
  async checkVerification(tokenAddress) {
    try {
      const url = `${BASESCAN_API}?module=contract&action=getsourcecode&address=${tokenAddress}&apikey=${this.basescanApiKey}`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.status === '1' && data.result && data.result[0]) {
        const contract = data.result[0];
        const isVerified = contract.SourceCode && contract.SourceCode.length > 0;

        return {
          isVerified,
          sourceCode: isVerified ? contract.SourceCode : null,
          contractName: contract.ContractName || null,
          compiler: contract.CompilerVersion || null,
          optimization: contract.OptimizationUsed === '1',
        };
      }

      return { isVerified: false, sourceCode: null };
    } catch (error) {
      console.error(`[SECURITY] Verification check error: ${error.message}`);
      return { isVerified: false, sourceCode: null, error: error.message };
    }
  }

  /**
   * Analyze source code for honeypot patterns
   */
  analyzeSourceCode(sourceCode) {
    const flags = {
      hasBlacklist: false,
      hasFeeManipulation: false,
      hasTradingControls: false,
      hasMaxLimits: false,
      hasMintFunction: false,
      hasOwnerPrivileges: false,
    };
    const warnings = [];
    const codeLower = sourceCode.toLowerCase();

    // Check for blacklist functions
    for (const sig of HONEYPOT_SIGNATURES.blacklist) {
      if (codeLower.includes(sig.toLowerCase())) {
        flags.hasBlacklist = true;
        warnings.push(`Blacklist function detected: ${sig}`);
        break;
      }
    }

    // Check for fee manipulation
    for (const sig of HONEYPOT_SIGNATURES.fees) {
      if (codeLower.includes(sig.toLowerCase())) {
        flags.hasFeeManipulation = true;
        warnings.push(`Fee manipulation function detected: ${sig}`);
        break;
      }
    }

    // Check for trading controls
    for (const sig of HONEYPOT_SIGNATURES.trading) {
      if (codeLower.includes(sig.toLowerCase())) {
        flags.hasTradingControls = true;
        warnings.push(`Trading control function detected: ${sig}`);
        break;
      }
    }

    // Check for max limits
    for (const sig of HONEYPOT_SIGNATURES.limits) {
      if (codeLower.includes(sig.toLowerCase())) {
        flags.hasMaxLimits = true;
        warnings.push(`Max transaction limit detected: ${sig}`);
        break;
      }
    }

    // Check for mint functions
    for (const sig of HONEYPOT_SIGNATURES.mint) {
      if (codeLower.includes(`function ${sig.toLowerCase()}`)) {
        flags.hasMintFunction = true;
        warnings.push(`Mint function detected: ${sig}`);
        break;
      }
    }

    // Check for owner privileges
    for (const sig of HONEYPOT_SIGNATURES.ownerOnly) {
      if (codeLower.includes(sig.toLowerCase())) {
        flags.hasOwnerPrivileges = true;
        warnings.push(`Owner privilege function detected: ${sig}`);
        break;
      }
    }

    // Check for high fees in code
    const feeMatch = sourceCode.match(/(\d+)\s*%|fee\s*=\s*(\d+)/gi);
    if (feeMatch) {
      for (const match of feeMatch) {
        const num = parseInt(match.replace(/\D/g, ''));
        if (num > 10) {
          warnings.push(`High fee detected in code: ${num}%`);
        }
      }
    }

    return { flags, warnings };
  }

  /**
   * Analyze bytecode for known honeypot patterns (when source not available)
   */
  async analyzeBytecode(tokenAddress) {
    const flags = {};
    const warnings = [];

    try {
      const bytecode = await this.provider.getCode(tokenAddress);

      if (bytecode === '0x' || bytecode.length < 10) {
        warnings.push('Contract has no bytecode (may be destroyed or EOA)');
        return { flags, warnings };
      }

      // Check bytecode length (very short contracts are suspicious)
      if (bytecode.length < 1000) {
        warnings.push('Very short bytecode - may be a proxy or simple token');
      }

      // Check for common proxy patterns
      if (bytecode.includes('363d3d373d3d3d363d73')) {
        warnings.push('Proxy contract detected - actual logic may be elsewhere');
      }

    } catch (error) {
      warnings.push(`Bytecode analysis error: ${error.message?.slice(0, 30)}`);
    }

    return { flags, warnings };
  }

  /**
   * Calculate overall risk level based on flags and warnings
   */
  calculateRiskLevel(flags, warnings) {
    let riskScore = 0;

    // High risk indicators
    if (flags.hasBlacklist) riskScore += 30;
    if (flags.hasMintFunction) riskScore += 25;
    if (flags.hasFeeManipulation) riskScore += 20;
    if (flags.hasTradingControls) riskScore += 15;
    if (flags.hasMaxLimits) riskScore += 10;
    if (flags.hasOwnerPrivileges) riskScore += 10;

    // Warnings add minor risk
    riskScore += warnings.length * 5;

    if (riskScore >= 50) return 'high';
    if (riskScore >= 25) return 'medium';
    if (riskScore > 0) return 'low';
    return 'none';
  }

  /**
   * Get a formatted risk summary for display
   */
  formatRiskSummary(analysis) {
    const { honeypotRisk, isVerified, warnings, flags } = analysis;

    const riskEmoji = {
      high: '🔴',
      medium: '🟡',
      low: '🟢',
      none: '✅',
      unknown: '❓',
    };

    let summary = `${riskEmoji[honeypotRisk] || '❓'} Risk: ${honeypotRisk.toUpperCase()}`;
    summary += `\n${isVerified ? '✓ Verified' : '⚠ Unverified'}`;

    if (warnings.length > 0) {
      summary += `\n⚠ ${warnings.slice(0, 3).join(', ')}`;
      if (warnings.length > 3) {
        summary += ` (+${warnings.length - 3} more)`;
      }
    }

    return summary;
  }
}

/**
   * Analyze top holder concentrations
   * @param {string} tokenAddress - Token contract address
   * @returns {Object} Holder analysis with concentration data
   */
  async analyzeHolders(tokenAddress) {
    const result = {
      totalSupply: 0,
      topHolders: [],
      concentrationRisk: 'unknown',
      warnings: [],
    };

    try {
      // Create token contract instance
      const tokenContract = new ethers.Contract(
        tokenAddress,
        [
          'function totalSupply() view returns (uint256)',
          'function balanceOf(address) view returns (uint256)',
          'function decimals() view returns (uint8)',
        ],
        this.provider
      );

      // Get total supply
      const [totalSupply, decimals] = await Promise.all([
        tokenContract.totalSupply(),
        tokenContract.decimals().catch(() => 18),
      ]);

      result.totalSupply = Number(ethers.formatUnits(totalSupply, decimals));

      // Use BaseScan API to get top holders
      const holdersData = await this.fetchTopHolders(tokenAddress);

      if (holdersData && holdersData.length > 0) {
        result.topHolders = holdersData.slice(0, 10).map((h) => ({
          address: h.address,
          balance: h.balance,
          percentage: h.percentage,
        }));

        // Calculate concentration metrics
        const top1Percent = holdersData[0]?.percentage || 0;
        const top10Percent = holdersData.slice(0, 10).reduce((sum, h) => sum + (h.percentage || 0), 0);

        // Risk assessment based on concentration
        if (top1Percent > 50) {
          result.concentrationRisk = 'critical';
          result.warnings.push(`Single wallet holds ${top1Percent.toFixed(1)}% of supply`);
        } else if (top1Percent > 30) {
          result.concentrationRisk = 'high';
          result.warnings.push(`Top holder has ${top1Percent.toFixed(1)}% of supply`);
        } else if (top10Percent > 80) {
          result.concentrationRisk = 'high';
          result.warnings.push(`Top 10 wallets hold ${top10Percent.toFixed(1)}% of supply`);
        } else if (top10Percent > 60) {
          result.concentrationRisk = 'medium';
          result.warnings.push(`Top 10 wallets hold ${top10Percent.toFixed(1)}% of supply`);
        } else {
          result.concentrationRisk = 'low';
        }
      } else {
        result.warnings.push('Could not fetch holder data');
      }
    } catch (error) {
      result.warnings.push(`Holder analysis error: ${error.message?.slice(0, 40)}`);
    }

    return result;
  }

  /**
   * Fetch top holders from BaseScan API
   */
  async fetchTopHolders(tokenAddress) {
    try {
      // BaseScan token holders endpoint
      const url = `${BASESCAN_API}?module=token&action=tokenholderlist&contractaddress=${tokenAddress}&page=1&offset=20&apikey=${this.basescanApiKey}`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.status === '1' && data.result) {
        return data.result.map((holder) => ({
          address: holder.TokenHolderAddress,
          balance: parseFloat(holder.TokenHolderQuantity) / 1e18,
          percentage: parseFloat(holder.TokenHolderQuantity) / 1e18, // Will be calculated properly with total supply
        }));
      }

      return [];
    } catch (error) {
      console.error(`[SECURITY] Holder fetch error: ${error.message}`);
      return [];
    }
  }

  /**
   * Format holder analysis for display
   */
  formatHolderSummary(analysis) {
    const { concentrationRisk, topHolders, warnings } = analysis;

    const riskEmoji = {
      critical: '🔴',
      high: '🟠',
      medium: '🟡',
      low: '🟢',
      unknown: '❓',
    };

    let summary = `${riskEmoji[concentrationRisk] || '❓'} Holder Risk: ${concentrationRisk.toUpperCase()}`;

    if (topHolders.length > 0) {
      const top1 = topHolders[0];
      summary += `\nTop holder: ${top1.percentage?.toFixed(1) || '?'}%`;
    }

    if (warnings.length > 0) {
      summary += `\n⚠ ${warnings[0]}`;
    }

    return summary;
  }
}

module.exports = SecurityAnalyzer;
