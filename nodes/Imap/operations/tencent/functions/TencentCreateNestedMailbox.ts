import { IExecuteFunctions, INodeExecutionData, IDataObject } from 'n8n-workflow';
import { ImapFlow } from 'imapflow';
import { IResourceOperationDef } from '../../../utils/CommonDefinitions';

/**
 * Tencent企业邮箱 - Create Nested Mailbox Operation
 *
 * Tencent企业邮箱 does not auto-create parent folders when creating nested mailbox paths.
 * This operation creates each level one by one to ensure the full path is created.
 *
 * Example: "标签/工作/项目A" will create:
 *   1. "标签"
 *   2. "标签/工作"
 *   3. "标签/工作/项目A"
 *
 * Note: Tencent企业邮箱 limitations:
 * - Cannot create subfolders under system mailboxes (INBOX, Sent, Drafts, etc.)
 * - Custom keywords/flags are NOT supported (server claims support but doesn't persist)
 * - Use folders as "labels" instead of IMAP keywords
 */
export const tencentCreateNestedMailboxOperation: IResourceOperationDef = {
  operation: {
    name: 'Create Nested Folder',
    value: 'tencentCreateNestedMailbox',
    description: 'Create a folder path with automatic parent creation (Tencent企业邮箱)',
    action: 'Create nested folder path for Tencent',
  },
  parameters: [
    {
      displayName: 'Folder Path',
      name: 'nestedMailboxPath',
      type: 'string',
      default: '',
      description: 'Full path of the folder to create. Parent folders will be created automatically. Example: "标签/工作/项目A" or "Labels/Work/ProjectA"',
      required: true,
      placeholder: '标签/重要',
    },
    {
      displayName: 'Delimiter',
      name: 'delimiter',
      type: 'string',
      default: '/',
      description: 'Folder path delimiter. Tencent企业邮箱 uses "/"',
      required: false,
    },
    {
      displayName: 'Options',
      name: 'options',
      type: 'collection',
      placeholder: 'Add Option',
      default: {},
      options: [
        {
          displayName: 'Skip If Exists',
          name: 'skipExisting',
          type: 'boolean',
          default: true,
          description: 'Whether to skip creation if the folder already exists (instead of throwing error)',
        },
        {
          displayName: 'Return All Levels',
          name: 'returnAllCreated',
          type: 'boolean',
          default: false,
          description: 'Whether to return information about all created folders (including parents)',
        },
      ],
    },
  ],
  async executeImapAction(context: IExecuteFunctions, itemIndex: number, client: ImapFlow): Promise<INodeExecutionData[] | null> {
    const returnData: INodeExecutionData[] = [];

    const mailboxPath = context.getNodeParameter('nestedMailboxPath', itemIndex) as string;
    const delimiter = context.getNodeParameter('delimiter', itemIndex, '/') as string;
    const options = context.getNodeParameter('options', itemIndex) as {
      skipExisting?: boolean;
      returnAllCreated?: boolean;
    };

    const skipExisting = options.skipExisting !== false;
    const returnAllCreated = options.returnAllCreated === true;

    if (!mailboxPath || mailboxPath.trim() === '') {
      throw new Error('Folder path is required');
    }

    const trimmedPath = mailboxPath.trim();
    const parts = trimmedPath.split(delimiter).filter(p => p.length > 0);

    if (parts.length === 0) {
      throw new Error('Invalid folder path');
    }

    // Check for system folder restrictions
    const systemFolders = ['INBOX', 'Sent Messages', 'Drafts', 'Junk', 'Deleted Messages', '已删除邮件', '垃圾邮件'];
    if (systemFolders.some(sf => parts[0] === sf || parts[0].toLowerCase() === sf.toLowerCase())) {
      throw new Error(`Cannot create subfolders under system folder "${parts[0]}". Tencent企业邮箱 does not allow this.`);
    }

    context.logger?.info(`[Tencent] Creating nested folder path: "${trimmedPath}" (${parts.length} levels)`);

    // Get existing mailboxes to check what already exists
    const existingMailboxes = await client.list();
    const existingPaths = new Set(existingMailboxes.map((mb: any) => mb.path));

    const createdFolders: IDataObject[] = [];
    const skippedFolders: string[] = [];
    let currentPath = '';

    // Create each level one by one (required for Tencent企业邮箱)
    for (let i = 0; i < parts.length; i++) {
      currentPath = currentPath ? `${currentPath}${delimiter}${parts[i]}` : parts[i];
      const isLastLevel = i === parts.length - 1;

      if (existingPaths.has(currentPath)) {
        context.logger?.info(`[Tencent] Folder already exists: "${currentPath}"`);
        skippedFolders.push(currentPath);

        if (isLastLevel && !skipExisting) {
          throw new Error(`Folder "${currentPath}" already exists`);
        }
        continue;
      }

      try {
        context.logger?.info(`[Tencent] Creating folder level ${i + 1}: "${currentPath}"`);
        const createResult = await client.mailboxCreate(currentPath);

        createdFolders.push({
          path: currentPath,
          level: i + 1,
          isTarget: isLastLevel,
          created: createResult?.created || true,
        });

        // Add to existing set for subsequent checks
        existingPaths.add(currentPath);
      } catch (error) {
        const errorMessage = (error as Error).message;

        // Check if it's an "already exists" error
        if (errorMessage.includes('ALREADYEXISTS') || errorMessage.includes('already exists')) {
          context.logger?.info(`[Tencent] Folder already exists (concurrent): "${currentPath}"`);
          skippedFolders.push(currentPath);
          existingPaths.add(currentPath);

          if (isLastLevel && !skipExisting) {
            throw new Error(`Folder "${currentPath}" already exists`);
          }
          continue;
        }

        // Re-throw other errors
        throw new Error(`[Tencent] Failed to create folder "${currentPath}": ${errorMessage}`);
      }
    }

    // Build response
    const jsonData: IDataObject = {
      provider: 'Tencent企业邮箱',
      path: trimmedPath,
      delimiter: delimiter,
      totalLevels: parts.length,
      createdCount: createdFolders.length,
      skippedCount: skippedFolders.length,
      success: true,
    };

    if (returnAllCreated) {
      jsonData.createdFolders = createdFolders;
      jsonData.skippedFolders = skippedFolders;
    } else {
      // Just return info about the target folder
      const targetFolder = createdFolders.find(f => f.isTarget) ||
        (skippedFolders.includes(trimmedPath) ? { path: trimmedPath, existed: true } : null);
      jsonData.targetFolder = targetFolder;
    }

    returnData.push({ json: jsonData });
    return returnData;
  },
};
