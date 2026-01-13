/**
 * IMAP Client Factory
 * Creates and configures ImapFlow client instances
 */

import { ImapFlow } from "imapflow";
import { Logger as N8nLogger } from "n8n-workflow";
import { ImapCredentialsData } from "../../../../credentials/ImapCredentials.credentials";
import { ImapFlowErrorCatcher, ImapLoggerEntryMessage, ImapLoggerEntryError } from "./errors";

// ============================================================================
// Logger Converter
// ============================================================================

/**
 * Converts ImapFlow logger entries to n8n logger entries and logs them
 * Only logs info/debug entries if enableDebugLogs is true
 */
class ImapLoggerToN8nConverter {
  private n8nLogger?: N8nLogger;
  private enableDebugLogs: boolean;

  constructor(enableDebugLogs: boolean, n8nLogger?: N8nLogger) {
    this.n8nLogger = n8nLogger;
    this.enableDebugLogs = enableDebugLogs;
  }

  public info(obj: object) {
    if (this.enableDebugLogs) {
      const entry = obj as ImapLoggerEntryMessage;
      if (!this.n8nLogger) {
        return;
      }
      this.n8nLogger.info(`IMAP info: ${entry.msg}`);
    }
  }

  public debug(obj: object) {
    if (this.enableDebugLogs) {
      const entry = obj as ImapLoggerEntryMessage;
      if (!this.n8nLogger) {
        return;
      }
      this.n8nLogger.debug(`IMAP debug: ${entry.msg}`);
    }
  }

  public error(obj: object) {
    const entry = obj as ImapLoggerEntryError;
    ImapFlowErrorCatcher.getInstance().onImapError(entry);
    if (!this.n8nLogger) {
      return;
    }
    this.n8nLogger.error(`IMAP error: ${JSON.stringify(entry)}`);
  }

  public warn(obj: object) {
    const entry = obj as ImapLoggerEntryError;
    ImapFlowErrorCatcher.getInstance().onImapWarning(entry);
    if (!this.n8nLogger) {
      return;
    }
    this.n8nLogger.warn(`IMAP warning: ${JSON.stringify(entry)}`);
  }
}

// ============================================================================
// Client Factory
// ============================================================================

/**
 * Creates an ImapFlow client with the provided credentials
 *
 * @param credentials - IMAP server credentials
 * @param logger - Optional n8n logger for debug output
 * @param enableDebugLogs - Whether to enable verbose debug logging
 * @returns Configured ImapFlow client instance
 */
export function createImapClient(
  credentials: ImapCredentialsData,
  logger?: N8nLogger,
  enableDebugLogs: boolean = false
): ImapFlow {
  const loggerConverter = new ImapLoggerToN8nConverter(enableDebugLogs, logger);

  const client = new ImapFlow({
    host: credentials!.host as string,
    port: credentials!.port as number,
    secure: credentials!.tls as boolean,
    tls: {
      rejectUnauthorized: !credentials!.allowUnauthorizedCerts as boolean,
    },
    auth: {
      user: credentials!.user as string,
      pass: credentials!.password as string,
    },
    logger: loggerConverter,
  });

  return client;
}
