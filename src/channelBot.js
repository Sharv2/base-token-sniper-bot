const TelegramBot = require('node-telegram-bot-api');

class ChannelBot {
  constructor(botToken, channelId) {
    this.bot = new TelegramBot(botToken, { polling: false });
    this.channelId = channelId;
  }

  formatNumber(num) {
    if (num >= 1000000) return `${(num / 1000000).toFixed(2)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(2)}K`;
    return num.toFixed(2);
  }

  formatTime(deployTimestamp) {
    const now = Date.now();
    const diff = Math.floor((now - deployTimestamp) / 1000);
    const mins = Math.floor(diff / 60);
    const secs = diff % 60;
    return `${mins}m ${secs}s`;
  }

  // Escape special markdown characters
  escapeMarkdown(text) {
    if (!text) return '';
    return text.replace(/([_*\[\]()~`>#+\-=|{}.!])/g, '\\$1');
  }

  buildMessage(tokenData) {
    const {
      symbol,
      marketCap,
      liquidityEth,
      lpLockStatus,
      deployTimestamp,
      contractAddress,
      securityAnalysis,
      holderAnalysis,
    } = tokenData;

    // Escape symbol for Markdown safety
    const safeSymbol = this.escapeMarkdown(symbol);

    // Build LP lock status line
    let lpLine = '🔓 Unlocked';
    if (lpLockStatus) {
      if (lpLockStatus.isLocked) {
        const detail = lpLockStatus.lockDetails?.[0];
        if (detail?.type === 'burned') {
          lpLine = `🔥 Burned: ${lpLockStatus.lockedPercent.toFixed(0)}%`;
        } else if (detail?.locker) {
          lpLine = `🔒 Locked (${detail.locker}): ${lpLockStatus.lockedPercent.toFixed(0)}%`;
        } else {
          lpLine = `🔒 Locked: ${lpLockStatus.lockedPercent.toFixed(0)}%`;
        }
      } else if (lpLockStatus.lockedPercent > 0) {
        lpLine = `🔓 Partial: ${lpLockStatus.lockedPercent.toFixed(0)}%`;
      }
    }

    // Build verification status
    let verifiedLine = '❓ Unknown';
    if (securityAnalysis) {
      verifiedLine = securityAnalysis.isVerified ? '✅ Verified' : '⚠️ Unverified';
    }

    // Build honeypot risk line
    let riskLine = '';
    if (securityAnalysis && securityAnalysis.honeypotRisk !== 'none') {
      const riskEmoji = {
        high: '🔴',
        medium: '🟡',
        low: '🟢',
        unknown: '❓',
      };
      riskLine = `\nRisk: ${riskEmoji[securityAnalysis.honeypotRisk] || '❓'} ${securityAnalysis.honeypotRisk.toUpperCase()}`;

      // Add top warnings
      if (securityAnalysis.warnings && securityAnalysis.warnings.length > 0) {
        const topWarnings = securityAnalysis.warnings.slice(0, 2);
        riskLine += `\n⚠️ ${topWarnings.join(', ')}`;
      }
    }

    // Build holder concentration line
    let holderLine = '';
    if (holderAnalysis && holderAnalysis.concentrationRisk !== 'low' && holderAnalysis.concentrationRisk !== 'unknown') {
      const concEmoji = {
        critical: '🔴',
        high: '🟠',
        medium: '🟡',
      };
      holderLine = `\nHolders: ${concEmoji[holderAnalysis.concentrationRisk] || '❓'} ${holderAnalysis.concentrationRisk.toUpperCase()}`;
      if (holderAnalysis.warnings && holderAnalysis.warnings.length > 0) {
        holderLine += ` (${holderAnalysis.warnings[0]})`;
      }
    }

    return `🆕 *New Token Detected\\!*

*Ticker:* \\$${safeSymbol}
*Market Cap:* \\$${this.formatNumber(marketCap)}
*LP:* ${liquidityEth.toFixed(2)} ETH
*LP Lock:* ${lpLine}
*Contract:* ${verifiedLine}
*Age:* ${this.formatTime(deployTimestamp)}${riskLine}${holderLine}

\`${contractAddress}\`
[BaseScan](https://basescan.org/token/${contractAddress}) \\| [DEXScreener](https://dexscreener.com/base/${contractAddress})`;
  }

  buildLpLockMessage(tokenData) {
    const { symbol, contractAddress, liquidityEth, lpLockStatus } = tokenData;
    const safeSymbol = this.escapeMarkdown(symbol);

    let lockDetail = 'Locked';
    if (lpLockStatus?.lockDetails?.[0]?.locker) {
      lockDetail = `Locked via ${lpLockStatus.lockDetails[0].locker}`;
    } else if (lpLockStatus?.lockDetails?.[0]?.type === 'burned') {
      lockDetail = 'Burned';
    }

    return `🔒 *LP ${lockDetail}\\!*

*Ticker:* \\$${safeSymbol}
*LP:* ${liquidityEth.toFixed(2)} ETH
*Locked:* ${lpLockStatus?.lockedPercent?.toFixed(0) || '100'}%

\`${contractAddress}\`
[BaseScan](https://basescan.org/token/${contractAddress})`;
  }

  async sendNewTokenAlert(tokenData) {
    try {
      const message = this.buildMessage(tokenData);
      await this.bot.sendMessage(this.channelId, message, {
        parse_mode: 'MarkdownV2',
        disable_web_page_preview: true
      });
      console.log(`[ALERT] Sent: $${tokenData.symbol}`);
      return true;
    } catch (error) {
      console.error('[ALERT ERROR]', error.message?.slice(0, 60));
      // Fallback to plain text if markdown fails
      try {
        const plainMessage = this.buildPlainMessage(tokenData);
        await this.bot.sendMessage(this.channelId, plainMessage, {
          disable_web_page_preview: true
        });
        return true;
      } catch (e) {
        return false;
      }
    }
  }

  buildPlainMessage(tokenData) {
    const { symbol, marketCap, liquidityEth, contractAddress } = tokenData;
    return `🆕 New Token: $${symbol}
MC: $${this.formatNumber(marketCap)}
LP: ${liquidityEth.toFixed(2)} ETH
${contractAddress}
https://basescan.org/token/${contractAddress}`;
  }

  async sendLpLockAlert(tokenData) {
    try {
      const message = this.buildLpLockMessage(tokenData);
      await this.bot.sendMessage(this.channelId, message, {
        parse_mode: 'MarkdownV2',
        disable_web_page_preview: true
      });
      console.log(`[ALERT] LP lock: $${tokenData.symbol}`);
      return true;
    } catch (error) {
      console.error('[ALERT ERROR]', error.message?.slice(0, 60));
      return false;
    }
  }

  async testConnection() {
    try {
      const me = await this.bot.getMe();
      console.log(`[BOT] Connected as @${me.username}`);
      return true;
    } catch (error) {
      console.error('[ERROR] Bot connection failed:', error.message);
      return false;
    }
  }

  async sendStartupMessage() {
    try {
      const message = `🤖 *Bot Started\\!*

Base Token Sniper is now monitoring\\.

Status: ✅ ONLINE
Time: ${new Date().toUTCString().replace(/[()]/g, '')}`;

      await this.bot.sendMessage(this.channelId, message, {
        parse_mode: 'MarkdownV2',
        disable_web_page_preview: true
      });
      console.log('[BOT] Startup message sent');
      return true;
    } catch (error) {
      console.error('[ERROR] Startup message failed:', error.message);
      return false;
    }
  }
}

module.exports = ChannelBot;
