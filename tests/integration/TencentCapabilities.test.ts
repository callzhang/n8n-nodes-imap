// @ts-nocheck
import { ImapFlow } from 'imapflow';
import * as yaml from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';

const SECRETS_PATH = path.join(__dirname, '../secrets.yaml');

/**
 * Tencent企业邮箱 Capabilities Test
 * Explores what IMAP features are supported
 */
describe('Tencent Capabilities Exploration', () => {
    jest.setTimeout(120000);
    let client: ImapFlow;
    let config: any;

    beforeAll(async () => {
        try {
            const secretsFile = fs.readFileSync(SECRETS_PATH, 'utf8');
            const secrets = yaml.load(secretsFile) || {};
            config = secrets?.tencent || secrets?.qq;
        } catch (error) {
            console.warn('secrets.yaml not found');
            return;
        }

        if (!config) {
            console.warn('Tencent config not found');
            return;
        }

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

    test('should list server capabilities', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        // Check capabilities
        console.log('\n📋 Server Capabilities:');
        console.log('ID:', client.id);
        console.log('Capabilities:', client.capabilities);
        console.log('Enabled Extensions:', client.enabled);

        // Check if PERMANENTFLAGS is available
        const mailbox = await client.mailboxOpen('INBOX', { readOnly: true });
        console.log('\n📬 Mailbox Info:');
        console.log('Path:', mailbox.path);
        console.log('Exists:', mailbox.exists);
        console.log('Permanent Flags:', mailbox.permanentFlags);
        console.log('Flags:', mailbox.flags);
        console.log('UIDVALIDITY:', mailbox.uidValidity);

        expect(client.capabilities).toBeDefined();
    });

    test('should list all mailboxes with details', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        const mailboxes = await client.list();
        console.log('\n📁 All Mailboxes:');

        for (const mb of mailboxes) {
            console.log(`  - ${mb.path}`);
            console.log(`    Name: ${mb.name}`);
            console.log(`    Flags: ${mb.flags ? Array.from(mb.flags).join(', ') : 'none'}`);
            console.log(`    Delimiter: ${mb.delimiter}`);
            console.log(`    SpecialUse: ${mb.specialUse || 'none'}`);
        }

        expect(mailboxes).toBeDefined();
    });

    test('should check if custom keywords/flags are supported', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        const mailbox = await client.mailboxOpen('INBOX', { readOnly: false });
        console.log('\n🏷️ Flag Support:');
        console.log('Permanent Flags:', mailbox.permanentFlags);

        // Check if server allows custom keywords
        const supportsKeywords = mailbox.permanentFlags?.has('\\*');
        console.log('Supports Custom Keywords (\\*):', supportsKeywords);

        // Try to find an email to test with
        const searchResults = await client.search({ all: true });
        if (searchResults && searchResults.length > 0) {
            const testUid = searchResults[0];
            console.log(`\n📧 Testing with UID: ${testUid}`);

            // Get current flags
            const msg = await client.fetchOne(testUid, { flags: true }, { uid: true });
            console.log('Current Flags:', msg?.flags ? Array.from(msg.flags) : []);

            // Try to add a custom keyword
            if (supportsKeywords) {
                console.log('\n🧪 Testing custom keyword...');
                try {
                    const testKeyword = 'TestLabel_' + Date.now();
                    const addResult = await client.messageFlagsAdd(testUid, [testKeyword], { uid: true });
                    console.log(`Add keyword "${testKeyword}":`, addResult);

                    // Check if it was added
                    const msgAfter = await client.fetchOne(testUid, { flags: true }, { uid: true });
                    console.log('Flags after add:', msgAfter?.flags ? Array.from(msgAfter.flags) : []);

                    // Remove the test keyword
                    const removeResult = await client.messageFlagsRemove(testUid, [testKeyword], { uid: true });
                    console.log(`Remove keyword "${testKeyword}":`, removeResult);
                } catch (error) {
                    console.log('Custom keyword test failed:', (error as Error).message);
                }
            }
        }

        expect(mailbox.permanentFlags).toBeDefined();
    });

    test('should test mailbox/folder operations', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n📂 Testing Mailbox Operations:');

        // Test create
        const testFolderName = 'Test_Label_' + Date.now();
        try {
            console.log(`Creating folder: ${testFolderName}`);
            await client.mailboxCreate(testFolderName);
            console.log('✅ Create succeeded');

            // List to verify
            const mailboxes = await client.list();
            const found = mailboxes.find((mb: any) => mb.path === testFolderName);
            console.log('Found in list:', !!found);

            // Try rename
            const newName = testFolderName + '_Renamed';
            try {
                console.log(`Renaming to: ${newName}`);
                await client.mailboxRename(testFolderName, newName);
                console.log('✅ Rename succeeded');
            } catch (error) {
                console.log('Rename failed:', (error as Error).message);
            }

            // Delete
            try {
                console.log(`Deleting: ${newName || testFolderName}`);
                await client.mailboxDelete(newName || testFolderName);
                console.log('✅ Delete succeeded');
            } catch (error) {
                console.log('Delete failed:', (error as Error).message);
                // Try original name
                try {
                    await client.mailboxDelete(testFolderName);
                } catch {}
            }
        } catch (error) {
            console.log('Create failed:', (error as Error).message);
        }

        expect(true).toBe(true);
    });

    test('should test setting standard flags', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: false });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails to test');
            return;
        }

        const testUid = searchResults[0];
        console.log('\n🚩 Testing Standard Flags on UID:', testUid);

        // Get current flags
        const before = await client.fetchOne(testUid, { flags: true }, { uid: true });
        console.log('Before:', before?.flags ? Array.from(before.flags) : []);

        // Try adding \\Flagged
        try {
            const result = await client.messageFlagsAdd(testUid, ['\\Flagged'], { uid: true });
            console.log('Add \\Flagged result:', result);

            const after = await client.fetchOne(testUid, { flags: true }, { uid: true });
            console.log('After add:', after?.flags ? Array.from(after.flags) : []);

            // Remove it
            await client.messageFlagsRemove(testUid, ['\\Flagged'], { uid: true });
            const final = await client.fetchOne(testUid, { flags: true }, { uid: true });
            console.log('After remove:', final?.flags ? Array.from(final.flags) : []);
        } catch (error) {
            console.log('Flag operation failed:', (error as Error).message);
        }

        expect(true).toBe(true);
    });

    test('should test all standard IMAP flags', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: false });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails to test');
            return;
        }

        const testUid = searchResults[0];
        console.log('\n🏴 Testing All Standard IMAP Flags on UID:', testUid);

        // Standard IMAP flags to test
        const standardFlags = [
            { flag: '\\Seen', name: 'Seen (Read)' },
            { flag: '\\Answered', name: 'Answered' },
            { flag: '\\Flagged', name: 'Flagged (Starred)' },
            { flag: '\\Draft', name: 'Draft' },
        ];

        // Get original flags to restore later
        const original = await client.fetchOne(testUid, { flags: true }, { uid: true });
        const originalFlags = original?.flags ? Array.from(original.flags) : [];
        console.log('Original flags:', originalFlags);

        const results: { flag: string; name: string; addSuccess: boolean; removeSuccess: boolean; persisted: boolean }[] = [];

        for (const { flag, name } of standardFlags) {
            console.log(`\n📌 Testing ${name} (${flag}):`);

            try {
                // Add the flag
                const addResult = await client.messageFlagsAdd(testUid, [flag], { uid: true });
                console.log(`  Add result: ${addResult}`);

                // Verify it was added
                const afterAdd = await client.fetchOne(testUid, { flags: true }, { uid: true });
                const flagsAfterAdd = afterAdd?.flags ? Array.from(afterAdd.flags) : [];
                const wasAdded = flagsAfterAdd.includes(flag);
                console.log(`  Persisted: ${wasAdded} - Flags: [${flagsAfterAdd.join(', ')}]`);

                // Remove the flag (to restore original state)
                const removeResult = await client.messageFlagsRemove(testUid, [flag], { uid: true });
                console.log(`  Remove result: ${removeResult}`);

                // Verify it was removed
                const afterRemove = await client.fetchOne(testUid, { flags: true }, { uid: true });
                const flagsAfterRemove = afterRemove?.flags ? Array.from(afterRemove.flags) : [];
                const wasRemoved = !flagsAfterRemove.includes(flag);
                console.log(`  Removed: ${wasRemoved}`);

                results.push({
                    flag,
                    name,
                    addSuccess: addResult === true,
                    removeSuccess: removeResult === true,
                    persisted: wasAdded,
                });
            } catch (error) {
                console.log(`  ❌ Error: ${(error as Error).message}`);
                results.push({
                    flag,
                    name,
                    addSuccess: false,
                    removeSuccess: false,
                    persisted: false,
                });
            }
        }

        // Restore original flags
        console.log('\n🔄 Restoring original flags...');
        try {
            await client.messageFlagsSet(testUid, originalFlags, { uid: true });
            console.log('✅ Original flags restored');
        } catch (error) {
            console.log('⚠️ Could not restore original flags:', (error as Error).message);
        }

        // Summary
        console.log('\n📊 Flag Support Summary:');
        console.log('='.repeat(60));
        for (const result of results) {
            const status = result.persisted ? '✅ WORKS' : '❌ NOT PERSISTED';
            console.log(`  ${result.name.padEnd(20)} ${result.flag.padEnd(12)} ${status}`);
        }

        const workingFlags = results.filter(r => r.persisted).length;
        console.log(`\nTotal: ${workingFlags}/${results.length} flags working`);

        expect(results.length).toBeGreaterThan(0);
    });

    test('should test flag set operation (replace all flags)', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: false });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails to test');
            return;
        }

        const testUid = searchResults[0];
        console.log('\n🔄 Testing Flag Set (Replace) on UID:', testUid);

        // Get original flags
        const original = await client.fetchOne(testUid, { flags: true }, { uid: true });
        const originalFlags = original?.flags ? Array.from(original.flags) : [];
        console.log('Original flags:', originalFlags);

        // Set to specific flags
        const testFlags = ['\\Seen', '\\Flagged'];
        console.log('Setting flags to:', testFlags);

        try {
            const setResult = await client.messageFlagsSet(testUid, testFlags, { uid: true });
            console.log('Set result:', setResult);

            // Verify
            const afterSet = await client.fetchOne(testUid, { flags: true }, { uid: true });
            const flagsAfterSet = afterSet?.flags ? Array.from(afterSet.flags) : [];
            console.log('Flags after set:', flagsAfterSet);

            // Check if flags match
            const hasAllTestFlags = testFlags.every(f => flagsAfterSet.includes(f));
            console.log('Has all test flags:', hasAllTestFlags);

            // Restore original
            console.log('Restoring original flags...');
            await client.messageFlagsSet(testUid, originalFlags, { uid: true });

            const restored = await client.fetchOne(testUid, { flags: true }, { uid: true });
            console.log('Restored flags:', restored?.flags ? Array.from(restored.flags) : []);

            expect(hasAllTestFlags).toBe(true);
        } catch (error) {
            console.log('Flag set failed:', (error as Error).message);
            // Try to restore
            try {
                await client.messageFlagsSet(testUid, originalFlags, { uid: true });
            } catch {}
        }
    });
});
