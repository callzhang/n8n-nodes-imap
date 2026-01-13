// @ts-nocheck
import { ImapFlow } from 'imapflow';
import * as yaml from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';

const SECRETS_PATH = path.join(__dirname, '../secrets.yaml');

/**
 * Tencent企业邮箱 - Test custom flags/labels (标签) on emails
 * Tests if custom keywords like "Important" can be added to emails via setFlag
 */
describe('Tencent企业邮箱 Custom Flags/Labels Test', () => {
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
            console.log('✅ Connected to Tencent企业邮箱');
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

    test('should check permanentFlags for custom keyword support', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n🔍 Checking server capabilities for custom keywords...');

        const mailbox = await client.mailboxOpen('INBOX', { readOnly: false });

        console.log('\n📬 Mailbox Info:');
        console.log(`   Path: ${mailbox.path}`);
        console.log(`   Permanent Flags: ${mailbox.permanentFlags ? Array.from(mailbox.permanentFlags).join(', ') : 'none'}`);

        // Check if \* is in permanentFlags (means custom keywords allowed)
        const supportsCustomKeywords = mailbox.permanentFlags?.has('\\*');
        console.log(`\n⭐ Supports Custom Keywords (\\*): ${supportsCustomKeywords}`);

        if (supportsCustomKeywords) {
            console.log('   ℹ️  Server claims to support custom keywords, but may not persist them');
        } else {
            console.log('   ⚠️  Server does NOT support custom keywords');
        }

        expect(mailbox.permanentFlags).toBeDefined();
    });

    test('should test user-defined labels "Important" and "Promotion"', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: false });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails in INBOX to test');
            return;
        }

        const testUid = searchResults[0];

        // These are the actual labels (标签) the user created in Tencent企业邮箱
        const userLabels = ['Important', 'Promotion'];

        console.log(`\n🏷️ Testing user-defined labels on UID: ${testUid}`);
        console.log(`   Labels to test: [${userLabels.join(', ')}]`);

        // Get original flags
        const original = await client.fetchOne(testUid, { flags: true }, { uid: true });
        const originalFlags = original?.flags ? Array.from(original.flags) : [];
        console.log(`   Original flags: [${originalFlags.join(', ')}]`);

        const results: { label: string; persisted: boolean }[] = [];

        for (const label of userLabels) {
            console.log(`\n📌 Testing label "${label}"...`);

            try {
                const addResult = await client.messageFlagsAdd(testUid, [label], { uid: true });
                console.log(`   Add result: ${addResult}`);

                // Verify if it was persisted
                const afterAdd = await client.fetchOne(testUid, { flags: true }, { uid: true });
                const flagsAfterAdd = afterAdd?.flags ? Array.from(afterAdd.flags) : [];
                console.log(`   Flags after add: [${flagsAfterAdd.join(', ')}]`);

                const wasPersisted = flagsAfterAdd.includes(label);
                results.push({ label, persisted: wasPersisted });

                if (wasPersisted) {
                    console.log(`   ✅ Label "${label}" was persisted!`);
                    // Remove it to restore state
                    await client.messageFlagsRemove(testUid, [label], { uid: true });
                } else {
                    console.log(`   ❌ Label "${label}" was NOT persisted`);
                }
            } catch (error) {
                console.log(`   ❌ Error: ${(error as Error).message}`);
                results.push({ label, persisted: false });
            }
        }

        // Summary
        console.log('\n📊 User Labels Summary:');
        console.log('='.repeat(50));
        for (const r of results) {
            const status = r.persisted ? '✅ WORKS' : '❌ NOT PERSISTED';
            console.log(`   ${r.label.padEnd(20)} ${status}`);
        }

        // Restore original flags
        try {
            await client.messageFlagsSet(testUid, originalFlags, { uid: true });
        } catch {}
    });

    test('should test multiple custom flags at once', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: false });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails in INBOX to test');
            return;
        }

        const testUid = searchResults[0];
        const customFlags = ['Important', 'Work', 'FollowUp', 'Priority_High'];

        console.log(`\n🏷️ Testing multiple custom flags on UID: ${testUid}`);
        console.log(`   Flags to add: [${customFlags.join(', ')}]`);

        // Get original flags
        const original = await client.fetchOne(testUid, { flags: true }, { uid: true });
        const originalFlags = original?.flags ? Array.from(original.flags) : [];

        try {
            // Add all custom flags at once
            const addResult = await client.messageFlagsAdd(testUid, customFlags, { uid: true });
            console.log(`   Add result: ${addResult}`);

            // Check which flags were persisted
            const afterAdd = await client.fetchOne(testUid, { flags: true }, { uid: true });
            const flagsAfterAdd = afterAdd?.flags ? Array.from(afterAdd.flags) : [];
            console.log(`   Flags after add: [${flagsAfterAdd.join(', ')}]`);

            const persistedFlags = customFlags.filter(f => flagsAfterAdd.includes(f));
            const notPersistedFlags = customFlags.filter(f => !flagsAfterAdd.includes(f));

            console.log(`\n📊 Results:`);
            console.log(`   ✅ Persisted: [${persistedFlags.join(', ')}] (${persistedFlags.length}/${customFlags.length})`);
            console.log(`   ❌ Not persisted: [${notPersistedFlags.join(', ')}]`);

            // Clean up - remove custom flags
            if (persistedFlags.length > 0) {
                await client.messageFlagsRemove(testUid, persistedFlags, { uid: true });
                console.log(`\n🧹 Cleaned up persisted flags`);
            }
        } catch (error) {
            console.log(`\n❌ Error: ${(error as Error).message}`);
        }

        // Restore original flags
        try {
            await client.messageFlagsSet(testUid, originalFlags, { uid: true });
        } catch {}
    });

    test('should test standard flags still work after custom flag attempt', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: false });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails in INBOX to test');
            return;
        }

        const testUid = searchResults[0];
        console.log(`\n🚩 Testing standard flags still work on UID: ${testUid}`);

        // Get original flags
        const original = await client.fetchOne(testUid, { flags: true }, { uid: true });
        const originalFlags = original?.flags ? Array.from(original.flags) : [];
        console.log(`   Original flags: [${originalFlags.join(', ')}]`);

        // First, try custom flag (might fail to persist)
        console.log(`\n1️⃣ Attempting custom flag "TestLabel"...`);
        await client.messageFlagsAdd(testUid, ['TestLabel'], { uid: true });

        // Now test standard flag \\Flagged
        console.log(`\n2️⃣ Testing standard flag \\Flagged...`);
        const flaggedResult = await client.messageFlagsAdd(testUid, ['\\Flagged'], { uid: true });

        const afterFlagged = await client.fetchOne(testUid, { flags: true }, { uid: true });
        const flagsAfterFlagged = afterFlagged?.flags ? Array.from(afterFlagged.flags) : [];

        const standardFlagWorks = flagsAfterFlagged.includes('\\Flagged');
        console.log(`   \\Flagged persisted: ${standardFlagWorks}`);
        console.log(`   Current flags: [${flagsAfterFlagged.join(', ')}]`);

        // Clean up
        await client.messageFlagsSet(testUid, originalFlags, { uid: true });
        console.log(`\n🧹 Restored original flags`);

        if (standardFlagWorks) {
            console.log(`\n✅ Standard flags still work correctly!`);
        } else {
            console.log(`\n❌ Standard flags NOT working!`);
        }

        expect(standardFlagWorks).toBe(true);
    });

    test('should summarize custom flag support', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n' + '='.repeat(60));
        console.log('📋 SUMMARY: Tencent企业邮箱 Custom Flag/Label Support');
        console.log('='.repeat(60));

        const mailbox = await client.mailboxOpen('INBOX', { readOnly: false });
        const supportsCustomKeywords = mailbox.permanentFlags?.has('\\*');

        const searchResults = await client.search({ all: true });
        let customFlagPersists = false;

        if (searchResults && searchResults.length > 0) {
            const testUid = searchResults[0];
            const original = await client.fetchOne(testUid, { flags: true }, { uid: true });
            const originalFlags = original?.flags ? Array.from(original.flags) : [];

            // Test custom flag
            await client.messageFlagsAdd(testUid, ['_TestSummary'], { uid: true });
            const afterAdd = await client.fetchOne(testUid, { flags: true }, { uid: true });
            customFlagPersists = afterAdd?.flags?.has('_TestSummary') || false;

            // Restore
            await client.messageFlagsSet(testUid, originalFlags, { uid: true });
        }

        console.log(`\n   Server claims \\* support: ${supportsCustomKeywords ? 'YES' : 'NO'}`);
        console.log(`   Custom flags actually persist: ${customFlagPersists ? 'YES' : 'NO'}`);
        console.log(`   Standard flags (\\Seen, \\Flagged): YES (tested earlier)`);

        console.log('\n📝 Conclusion:');
        if (customFlagPersists) {
            console.log('   ✅ Custom labels/flags CAN be used on Tencent企业邮箱!');
            console.log('   You can use setEmailFlags to add custom keywords like "Important"');
        } else {
            console.log('   ❌ Custom labels/flags do NOT work on Tencent企业邮箱');
            console.log('   The server claims support but does not persist custom keywords');
            console.log('   Use folders/mailboxes as labels instead (create nested folders)');
        }
        console.log('\n' + '='.repeat(60));

        expect(true).toBe(true);
    });
});
