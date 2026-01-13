/**
 * IMAP Error Handling Utilities
 * Provides error catching and custom error classes for IMAP operations
 */

import { INode, JsonValue, NodeApiError } from "n8n-workflow";

// ============================================================================
// Interfaces
// ============================================================================

/**
 * Interface for debug/info entries that ImapFlow logger provides
 */
export interface ImapLoggerEntryMessage {
  msg: string;
  cid?: string;
  src?: string;
  [key: string]: any;
}

/**
 * Interface for error/warning entries that ImapFlow logger provides
 */
export interface ImapLoggerEntryError {
  err?: JsonValue;
  cid?: string;
  src?: string;
  [key: string]: any;
}

// ============================================================================
// Error List Class
// ============================================================================

/**
 * A list of errors/warnings caught from ImapFlow while executing commands
 */
export class ImapErrorsList {
  public caughtEntries: ImapLoggerEntryError[] = [];

  public addEntry(entry: ImapLoggerEntryError) {
    this.caughtEntries.push(entry);
  }

  public getCaughtEntries(): ImapLoggerEntryError[] {
    return this.caughtEntries;
  }

  public combineFullEntriesToString(): string {
    return JSON.stringify(this.caughtEntries, null, 2);
  }

  public toString(): string {
    if (this.caughtEntries.length === 0) {
      return "No additional details were provided by the IMAP server.";
    } else {
      return "The following errors were reported by the IMAP server: \n" + this.combineFullEntriesToString();
    }
  }
}

// ============================================================================
// Custom Error Class
// ============================================================================

/**
 * An error class that represents an error from the IMAP server
 * Extends NodeApiError and adds a description with the list of IMAP errors
 * that were caught while executing the command that caused the error.
 */
export class NodeImapError extends NodeApiError {
  constructor(node: INode, message: string, imapErrorsList: ImapErrorsList) {
    super(node, {}, {
      message: message,
      description: imapErrorsList.toString(),
    });
  }
}

// ============================================================================
// Error Catcher Singleton
// ============================================================================

/**
 * A singleton class that catches all errors/warning from ImapFlow and provides a list of them on demand
 *
 * @description This is needed because ImapFlow does not provide error details in thrown exceptions,
 * but only logs them internally while executing commands. So we need to catch them and provide them in case of an error.
 * Before executing any command that might fail, call `startErrorCatching()`, and if an exception is thrown,
 * call `stopAndGetErrors()` to get the list of errors that happened during the command execution.
 */
export class ImapFlowErrorCatcher {
  private static instance: ImapFlowErrorCatcher;
  private errorsList: ImapErrorsList = new ImapErrorsList();

  private isCatching = false;
  private catchWarnings = true;

  private constructor() {
    // private constructor
  }

  public static getInstance(): ImapFlowErrorCatcher {
    if (!ImapFlowErrorCatcher.instance) {
      ImapFlowErrorCatcher.instance = new ImapFlowErrorCatcher();
    }
    return ImapFlowErrorCatcher.instance;
  }

  private clear() {
    this.errorsList = new ImapErrorsList();
  }

  public startErrorCatching(catchWarnings: boolean = true) {
    // clear previous errors (assume that if we are catching errors, we don't need previous ones)
    this.clear();
    this.catchWarnings = catchWarnings;
    this.isCatching = true;
  }

  public stopAndGetCombinedErrorsString(): string {
    const imapErrorList = this.stopAndGetErrorsList();
    return imapErrorList.combineFullEntriesToString();
  }

  public stopAndGetErrorsList(): ImapErrorsList {
    this.isCatching = false;
    const ret_list = this.errorsList;
    this.clear();
    return ret_list;
  }

  public onImapError(error: object) {
    if (!this.isCatching) {
      return;
    }
    this.errorsList.addEntry(error as ImapLoggerEntryError);
  }

  public onImapWarning(warning: object) {
    if (!this.isCatching) {
      return;
    }
    if (!this.catchWarnings) {
      return;
    }
    this.errorsList.addEntry(warning as ImapLoggerEntryError);
  }
}
