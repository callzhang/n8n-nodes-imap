import { IResourceDef } from "../../utils/CommonDefinitions";
import { resourceTencent } from "./ResourceName";
import { tencentCreateNestedMailboxOperation } from "./functions/TencentCreateNestedMailbox";

/**
 * Tencent企业邮箱 specific operations
 *
 * These operations are designed to work around Tencent企业邮箱 IMAP limitations:
 * - Cannot create subfolders under system mailboxes (INBOX, Sent, etc.)
 * - Custom keywords/flags are claimed but not persisted
 * - Nested folders must be created level by level
 */
export const tencentResourceDefinitions: IResourceDef = {
  resource: resourceTencent,
  operationDefs: [
    tencentCreateNestedMailboxOperation,
  ],
};
