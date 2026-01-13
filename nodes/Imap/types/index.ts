/**
 * Type definitions for IMAP Enhanced Node
 * Centralizes all interfaces and enums used throughout the codebase
 */

import { ImapFlow, MessageStructureObject } from "imapflow";
import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeProperties,
  INodePropertyOptions,
  NodeExecutionWithMetadata
} from "n8n-workflow";

// ============================================================================
// Resource & Operation Definitions
// ============================================================================

/**
 * Defines an operation within a resource
 */
export interface IResourceOperationDef {
  operation: INodePropertyOptions;
  parameters: INodeProperties[];
  executeImapAction: (
    context: IExecuteFunctions,
    itemIndex: number,
    client: ImapFlow
  ) => Promise<INodeExecutionData[] | NodeExecutionWithMetadata[] | null>;
}

/**
 * Defines a resource with its operations
 */
export interface IResourceDef {
  resource: INodePropertyOptions;
  operationDefs: IResourceOperationDef[];
}

// ============================================================================
// Email Part Definitions
// ============================================================================

/**
 * Information about an email part/attachment
 */
export interface EmailPartInfo {
  partId: string;
  filename?: string;
  type: string;
  encoding?: string;
  size?: number;
  disposition?: string;
  parameters?: [string, string];
}

// ============================================================================
// Enums
// ============================================================================

/**
 * Email flags for search operations
 */
export enum EmailFlags {
  Answered = 'answered',
  Deleted = 'deleted',
  Draft = 'draft',
  Flagged = 'flagged',
  Recent = 'recent',
  Seen = 'seen',
}

/**
 * Email search filter fields
 */
export enum EmailSearchFilters {
  BCC = 'bcc',
  CC = 'cc',
  From = 'from',
  Subject = 'subject',
  Text = 'text',
  To = 'to',
  UID = 'uid',
}

/**
 * Standard IMAP flags (with backslash prefix)
 */
export enum ImapFlags {
  Answered = '\\Answered',
  Flagged = '\\Flagged',
  Deleted = '\\Deleted',
  Seen = '\\Seen',
  Draft = '\\Draft',
}

// ============================================================================
// Credentials
// ============================================================================

/**
 * Credential type identifiers
 */
export const CREDENTIALS_TYPE_THIS_NODE = 'imapThisNode';
export const CREDENTIALS_TYPE_CORE_IMAP_ACCOUNT = 'coreImapAccount';
export const CREDENTIALS_TYPE_OAUTH2 = 'oauth2';

// ============================================================================
// Helper Functions for Types
// ============================================================================

/**
 * Get part info from a body structure node (non-recursive)
 */
function getEmailPartInfoFromBodystructureNode(
  bodyStructure: MessageStructureObject
): EmailPartInfo {
  return {
    partId: bodyStructure.part || 'TEXT',
    type: bodyStructure.type,
    encoding: bodyStructure.encoding,
    size: bodyStructure.size,
    disposition: bodyStructure.disposition,
    filename: bodyStructure.dispositionParameters?.filename,
  };
}

/**
 * Recursively get all parts info from a body structure
 * @param context - Optional execution context (kept for backward compatibility)
 * @param bodyStructure - The email body structure to parse
 */
export function getEmailPartsInfoRecursive(
  context: IExecuteFunctions | any,
  bodyStructure: MessageStructureObject
): EmailPartInfo[] {
  const partsInfo: EmailPartInfo[] = [];

  // Process the current node
  partsInfo.push(getEmailPartInfoFromBodystructureNode(bodyStructure));

  // Check for child nodes
  if (bodyStructure.childNodes) {
    for (const childNode of bodyStructure.childNodes) {
      partsInfo.push(...getEmailPartsInfoRecursive(context, childNode));
    }
  }

  return partsInfo;
}
