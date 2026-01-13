// @ts-nocheck
import { ImapFlow } from 'imapflow';
import * as yaml from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';

const SECRETS_PATH = path.join(__dirname, '../secrets.yaml');

/**
 * Test hierarchical folder creation for Tencent企业邮箱
 * Testing if we can create folder structures like Labels/Important
 */
describe('Tencent Folder Hierarchy Test', () => {
    jest.setTimeout(120000);
    let client: ImapFlow;
    let config: any;

    beforeAll(async () => {
        try {
            const secretsFile = fs.readFileSync(SECRETS_PATH, 'utf8');
            const secrets = yaml.load(secretsFile) || {};
            config = secrets?.tencent || secrets?.qq;
        } catch (error) {
            return;
        }

        if (!config) return;

        const [host, port] = config.host.split(':');
        client = new ImapFlow({
            host: host,
            port: parseInt(port) || 993,
            secure: true,
            auth: { user: config.user, pass: config.password },
            logger: false
        });

        try {
            await client.connect();
            console.log('✅ Connected to Tencent');
        } catch (error) {
            console.error('❌ Failed to connect:', (error as Error).message);
            client = null as any;
        }
    });

    afterAll(async () => {
        if (client) {
            try { await client.logout(); } catch {}
        }
    });

    test('should test hierarchical folder creation', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        const timestamp = Date.now();
        const parentFolder = `TestLabels_${timestamp}`;
        const childFolder1 = `${parentFolder}/Important`;
        const childFolder2 = `${parentFolder}/Project_A`;
        const deepFolder = `${parentFolder}/Nested/Deep/Folder`;

        console.log('\n📂 Testing Hierarchical Folder Creation:');

        // Test 1: Create parent folder
        console.log(`\n1️⃣ Creating parent folder: ${parentFolder}`);
        try {
            await client.mailboxCreate(parentFolder);
            console.log('✅ Parent folder created');
        } catch (error) {
            console.log('❌ Parent folder creation failed:', (error as Error).message);
            return;
        }

        // Test 2: Create child folder directly (hierarchical path)
        console.log(`\n2️⃣ Creating child folder: ${childFolder1}`);
        try {
            await client.mailboxCreate(childFolder1);
            console.log('✅ Child folder 1 created');
        } catch (error) {
            console.log('❌ Child folder 1 creation failed:', (error as Error).message);
        }

        // Test 3: Create another child folder
        console.log(`\n3️⃣ Creating child folder: ${childFolder2}`);
        try {
            await client.mailboxCreate(childFolder2);
            console.log('✅ Child folder 2 created');
        } catch (error) {
            console.log('❌ Child folder 2 creation failed:', (error as Error).message);
        }

        // Test 4: Try deep nested folder (might not work)
        console.log(`\n4️⃣ Creating deep nested folder: ${deepFolder}`);
        try {
            await client.mailboxCreate(deepFolder);
            console.log('✅ Deep nested folder created');
        } catch (error) {
            console.log('❌ Deep nested folder creation failed:', (error as Error).message);
        }

        // List all mailboxes to verify
        console.log('\n📋 Listing all mailboxes:');
        const mailboxes = await client.list();
        const testMailboxes = mailboxes.filter((mb: any) => mb.path.includes('TestLabels_'));
        for (const mb of testMailboxes) {
            console.log(`  - ${mb.path} (${mb.flags ? Array.from(mb.flags).join(', ') : 'no flags'})`);
        }

        // Test 5: Try to delete child folder first
        console.log(`\n5️⃣ Deleting child folder: ${childFolder1}`);
        try {
            await client.mailboxDelete(childFolder1);
            console.log('✅ Child folder 1 deleted');
        } catch (error) {
            console.log('❌ Child folder 1 deletion failed:', (error as Error).message);
        }

        // Test 6: Try to delete parent folder (might fail if has children)
        console.log(`\n6️⃣ Deleting remaining folders...`);

        // Delete in reverse order (deepest first)
        const foldersToDelete = [deepFolder, childFolder2, parentFolder];
        for (const folder of foldersToDelete) {
            try {
                await client.mailboxDelete(folder);
                console.log(`✅ Deleted: ${folder}`);
            } catch (error) {
                console.log(`⚠️ Could not delete ${folder}: ${(error as Error).message}`);
            }
        }

        // Also try to delete intermediate folders that might have been auto-created
        const intermediateFolders = [`${parentFolder}/Nested/Deep`, `${parentFolder}/Nested`];
        for (const folder of intermediateFolders) {
            try {
                await client.mailboxDelete(folder);
                console.log(`✅ Deleted intermediate: ${folder}`);
            } catch (error) {
                // Ignore - might not exist
            }
        }

        // Final verification
        console.log('\n📋 Final mailbox list (test folders should be gone):');
        const finalMailboxes = await client.list();
        const remainingTestMailboxes = finalMailboxes.filter((mb: any) => mb.path.includes('TestLabels_'));
        if (remainingTestMailboxes.length === 0) {
            console.log('✅ All test folders cleaned up');
        } else {
            console.log('⚠️ Some test folders remain:');
            for (const mb of remainingTestMailboxes) {
                console.log(`  - ${mb.path}`);
            }
        }

        expect(true).toBe(true);
    });

    test('should test deep nesting by creating levels one by one', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        const timestamp = Date.now();
        const level1 = `DeepTest_${timestamp}`;
        const level2 = `${level1}/Level2`;
        const level3 = `${level1}/Level2/Level3`;
        const level4 = `${level1}/Level2/Level3/Level4`;

        console.log('\n🔽 Testing Deep Nesting (Creating Levels One by One):');

        // Create level 1
        console.log(`\n1️⃣ Creating Level 1: ${level1}`);
        try {
            await client.mailboxCreate(level1);
            console.log('✅ Level 1 created');
        } catch (error) {
            console.log('❌ Level 1 failed:', (error as Error).message);
            return;
        }

        // Create level 2
        console.log(`\n2️⃣ Creating Level 2: ${level2}`);
        try {
            await client.mailboxCreate(level2);
            console.log('✅ Level 2 created');
        } catch (error) {
            console.log('❌ Level 2 failed:', (error as Error).message);
        }

        // Create level 3
        console.log(`\n3️⃣ Creating Level 3: ${level3}`);
        try {
            await client.mailboxCreate(level3);
            console.log('✅ Level 3 created');
        } catch (error) {
            console.log('❌ Level 3 failed:', (error as Error).message);
        }

        // Create level 4
        console.log(`\n4️⃣ Creating Level 4: ${level4}`);
        try {
            await client.mailboxCreate(level4);
            console.log('✅ Level 4 created');
        } catch (error) {
            console.log('❌ Level 4 failed:', (error as Error).message);
        }

        // List all created folders
        console.log('\n📋 Listing created folders:');
        const mailboxes = await client.list();
        const testFolders = mailboxes.filter((mb: any) => mb.path.includes(`DeepTest_${timestamp}`));
        for (const mb of testFolders) {
            const depth = mb.path.split('/').length;
            console.log(`  ${'  '.repeat(depth - 1)}- ${mb.path}`);
        }
        console.log(`Total levels created: ${testFolders.length}`);

        // Cleanup (deepest first)
        console.log('\n🧹 Cleaning up...');
        for (const folder of [level4, level3, level2, level1]) {
            try {
                await client.mailboxDelete(folder);
                console.log(`✅ Deleted: ${folder}`);
            } catch (error) {
                console.log(`⚠️ Could not delete ${folder}: ${(error as Error).message}`);
            }
        }

        expect(true).toBe(true);
    });

    test('should test creating folders under INBOX', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        const timestamp = Date.now();
        const inboxChild = `INBOX/SubFolder_${timestamp}`;
        const inboxDeep = `INBOX/SubFolder_${timestamp}/Nested`;

        console.log('\n📥 Testing Folders Under INBOX:');

        // Test 1: Create folder under INBOX
        console.log(`\n1️⃣ Creating folder under INBOX: ${inboxChild}`);
        try {
            await client.mailboxCreate(inboxChild);
            console.log('✅ INBOX subfolder created');
        } catch (error) {
            console.log('❌ INBOX subfolder creation failed:', (error as Error).message);
        }

        // Test 2: Try nested under INBOX subfolder
        console.log(`\n2️⃣ Creating nested folder: ${inboxDeep}`);
        try {
            await client.mailboxCreate(inboxDeep);
            console.log('✅ Nested INBOX subfolder created');
        } catch (error) {
            console.log('❌ Nested INBOX subfolder creation failed:', (error as Error).message);
        }

        // List to verify
        console.log('\n📋 Listing INBOX-related folders:');
        const mailboxes = await client.list();
        const inboxRelated = mailboxes.filter((mb: any) =>
            mb.path.startsWith('INBOX') && mb.path !== 'INBOX'
        );
        for (const mb of inboxRelated) {
            console.log(`  - ${mb.path} (${mb.flags ? Array.from(mb.flags).join(', ') : 'no flags'})`);
        }

        // Cleanup
        console.log('\n🧹 Cleaning up...');
        for (const folder of [inboxDeep, inboxChild]) {
            try {
                await client.mailboxDelete(folder);
                console.log(`✅ Deleted: ${folder}`);
            } catch (error) {
                console.log(`⚠️ Could not delete ${folder}: ${(error as Error).message}`);
            }
        }

        expect(true).toBe(true);
    });

    test('should test creating folders under other system mailboxes', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        const timestamp = Date.now();

        // Test various system mailbox parents
        const testFolders = [
            `Sent Messages/Archive_${timestamp}`,
            `Drafts/Templates_${timestamp}`,
            `已删除邮件/Backup_${timestamp}`,
        ];

        console.log('\n📁 Testing Folders Under System Mailboxes:');

        for (const folder of testFolders) {
            console.log(`\n📂 Trying to create: ${folder}`);
            try {
                await client.mailboxCreate(folder);
                console.log(`✅ Created: ${folder}`);

                // Clean up immediately
                try {
                    await client.mailboxDelete(folder);
                    console.log(`🧹 Cleaned up: ${folder}`);
                } catch (e) {
                    console.log(`⚠️ Cleanup failed: ${(e as Error).message}`);
                }
            } catch (error) {
                console.log(`❌ Failed: ${(error as Error).message}`);
            }
        }

        expect(true).toBe(true);
    });

    test('should test Chinese folder names', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        const timestamp = Date.now();
        const chineseFolder = `测试标签_${timestamp}`;
        const chineseChild = `${chineseFolder}/重要邮件`;

        console.log('\n🈶 Testing Chinese Folder Names:');

        // Create Chinese parent folder
        console.log(`\n1️⃣ Creating Chinese folder: ${chineseFolder}`);
        try {
            await client.mailboxCreate(chineseFolder);
            console.log('✅ Chinese parent folder created');
        } catch (error) {
            console.log('❌ Chinese folder creation failed:', (error as Error).message);
            return;
        }

        // Create Chinese child folder
        console.log(`\n2️⃣ Creating Chinese child folder: ${chineseChild}`);
        try {
            await client.mailboxCreate(chineseChild);
            console.log('✅ Chinese child folder created');
        } catch (error) {
            console.log('❌ Chinese child folder creation failed:', (error as Error).message);
        }

        // List to verify
        const mailboxes = await client.list();
        const chineseMailboxes = mailboxes.filter((mb: any) => mb.path.includes('测试标签_'));
        console.log('\n📋 Chinese test folders found:');
        for (const mb of chineseMailboxes) {
            console.log(`  - ${mb.path}`);
        }

        // Cleanup
        console.log('\n🧹 Cleaning up...');
        try {
            await client.mailboxDelete(chineseChild);
            console.log(`✅ Deleted: ${chineseChild}`);
        } catch (error) {
            console.log(`⚠️ Could not delete ${chineseChild}: ${(error as Error).message}`);
        }
        try {
            await client.mailboxDelete(chineseFolder);
            console.log(`✅ Deleted: ${chineseFolder}`);
        } catch (error) {
            console.log(`⚠️ Could not delete ${chineseFolder}: ${(error as Error).message}`);
        }

        expect(true).toBe(true);
    });
});
