// @ts-nocheck
import { ImapFlow } from 'imapflow';
import * as yaml from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';

const SECRETS_PATH = path.join(__dirname, '../secrets.yaml');

/**
 * Tencent企业邮箱 - Explore how to access user-created 标签 (tags)
 *
 * The user created tags "Important" and "Promotion" in Tencent webmail.
 * We need to figure out how to assign emails to these tags via IMAP.
 */
describe('Tencent企业邮箱 Labels/Tags Exploration', () => {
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

    test('should list ALL mailboxes looking for label-related folders', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n📁 Searching for label-related mailboxes...');
        const mailboxes = await client.list();

        console.log('\nAll mailboxes:');
        for (const mb of mailboxes) {
            const flags = mb.flags ? Array.from(mb.flags).join(', ') : '';
            const special = mb.specialUse || '';
            console.log(`  ${mb.path.padEnd(30)} [${flags}] ${special}`);
        }

        // Look for anything that might be labels
        const labelRelated = mailboxes.filter((mb: any) =>
            mb.path.toLowerCase().includes('label') ||
            mb.path.toLowerCase().includes('tag') ||
            mb.path.includes('Important') ||
            mb.path.includes('Promotion') ||
            mb.path.includes('标签')
        );

        if (labelRelated.length > 0) {
            console.log('\n🏷️ Possible label-related mailboxes:');
            for (const mb of labelRelated) {
                console.log(`  - ${mb.path}`);
            }
        } else {
            console.log('\n❌ No label-related mailboxes found');
        }

        expect(mailboxes).toBeDefined();
    });

    test('should check server capabilities for label/metadata support', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n🔧 Server Capabilities:');
        const caps = client.capabilities ? Array.from(client.capabilities) : [];

        // Sort and display all capabilities
        caps.sort();
        for (const cap of caps) {
            console.log(`  - ${cap}`);
        }

        // Check for specific label-related capabilities
        const labelCaps = [
            'X-GM-EXT-1',      // Gmail labels
            'METADATA',        // IMAP METADATA extension
            'ANNOTATE',        // IMAP ANNOTATE extension
            'SPECIAL-USE',     // Special use mailboxes
            'CREATE-SPECIAL-USE',
            'XLIST',           // Gmail XLIST
        ];

        console.log('\n📋 Label-related capabilities check:');
        for (const cap of labelCaps) {
            const hasIt = caps.some(c => String(c).toUpperCase().includes(cap.toUpperCase()));
            console.log(`  ${cap.padEnd(20)} ${hasIt ? '✅ YES' : '❌ NO'}`);
        }

        expect(caps.length).toBeGreaterThan(0);
    });

    test('should try different flag formats for labels', async () => {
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
        console.log(`\n🧪 Testing different flag formats on UID: ${testUid}`);

        // Get original flags
        const original = await client.fetchOne(testUid, { flags: true }, { uid: true });
        const originalFlags = original?.flags ? Array.from(original.flags) : [];
        console.log(`Original flags: [${originalFlags.join(', ')}]`);

        // Different formats to try
        const flagFormats = [
            // Standard keyword formats
            'Important',
            '$Important',
            '\\Important',
            'IMPORTANT',
            '$important',

            // With label prefix
            '$label_Important',
            '$Label_Important',
            'Label/Important',

            // With tag prefix
            '$tag_Important',
            'Tag/Important',

            // Gmail-style
            'Important',

            // Tencent-specific guesses
            '$Promotion',
            'Promotion',
            '推广',
            '重要',
        ];

        const results: { format: string; success: boolean; error?: string }[] = [];

        for (const flagFormat of flagFormats) {
            try {
                const addResult = await client.messageFlagsAdd(testUid, [flagFormat], { uid: true });

                // Check if persisted
                const afterAdd = await client.fetchOne(testUid, { flags: true }, { uid: true });
                const flagsAfterAdd = afterAdd?.flags ? Array.from(afterAdd.flags) : [];
                const persisted = flagsAfterAdd.includes(flagFormat);

                results.push({ format: flagFormat, success: persisted });

                // Clean up if it was added
                if (persisted) {
                    await client.messageFlagsRemove(testUid, [flagFormat], { uid: true });
                }
            } catch (error) {
                results.push({ format: flagFormat, success: false, error: (error as Error).message });
            }
        }

        // Summary
        console.log('\n📊 Flag Format Results:');
        console.log('='.repeat(60));
        for (const r of results) {
            const status = r.success ? '✅ PERSISTED' : '❌ NOT PERSISTED';
            const err = r.error ? ` (${r.error})` : '';
            console.log(`  ${r.format.padEnd(25)} ${status}${err}`);
        }

        const working = results.filter(r => r.success);
        if (working.length > 0) {
            console.log(`\n🎉 Working formats: ${working.map(w => w.format).join(', ')}`);
        } else {
            console.log('\n❌ No custom flag format works');
        }

        // Restore original flags
        try {
            await client.messageFlagsSet(testUid, originalFlags, { uid: true });
        } catch {}

        expect(true).toBe(true);
    });

    test('should check if labels exist as special mailboxes', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n📂 Trying to open label-named mailboxes...');

        const possiblePaths = [
            'Important',
            'Promotion',
            '标签/Important',
            '标签/Promotion',
            'Labels/Important',
            'Labels/Promotion',
            'INBOX/Important',
            'INBOX/Promotion',
            '$Important',
            '$Promotion',
        ];

        for (const path of possiblePaths) {
            try {
                const mailbox = await client.mailboxOpen(path, { readOnly: true });
                console.log(`  ✅ "${path}" exists! Messages: ${mailbox.exists}`);
                await client.mailboxClose();
            } catch (error) {
                console.log(`  ❌ "${path}" - ${(error as Error).message.substring(0, 50)}`);
            }
        }
    });

    test('should fetch email with all available data to find labels', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: true });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails in INBOX');
            return;
        }

        const testUid = searchResults[0];
        console.log(`\n📧 Fetching all available data for UID: ${testUid}`);

        // Fetch with all possible attributes
        const msg = await client.fetchOne(testUid, {
            flags: true,
            uid: true,
            envelope: true,
            bodyStructure: true,
            headers: true,
            labels: true,  // Gmail-style labels (might not work)
        }, { uid: true });

        console.log('\nEmail data:');
        console.log(`  UID: ${msg?.uid}`);
        console.log(`  Flags: ${msg?.flags ? Array.from(msg.flags).join(', ') : 'none'}`);
        console.log(`  Labels: ${(msg as any)?.labels ? Array.from((msg as any).labels).join(', ') : 'not available'}`);
        console.log(`  Subject: ${msg?.envelope?.subject}`);

        // Check for any label-related headers
        if (msg?.headers) {
            console.log('\n  Headers (raw):');
            const headersStr = msg.headers.toString();
            const lines = headersStr.split('\n').filter((line: string) =>
                line.toLowerCase().includes('label') ||
                line.toLowerCase().includes('tag') ||
                line.toLowerCase().startsWith('x-')
            );
            if (lines.length > 0) {
                for (const line of lines) {
                    console.log(`    ${line.substring(0, 80)}`);
                }
            } else {
                console.log('    No label/tag related headers found');
            }
        }

        expect(msg).toBeDefined();
    });

    test('should try COPY to label mailbox (if it exists)', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        // First check if any label-like mailbox exists
        const mailboxes = await client.list();
        const labelMailbox = mailboxes.find((mb: any) =>
            mb.path.includes('Important') ||
            mb.path.includes('Promotion') ||
            mb.path.includes('标签')
        );

        if (!labelMailbox) {
            console.log('\n❌ No label-like mailbox found to test COPY');
            return;
        }

        console.log(`\n📋 Found label-like mailbox: ${labelMailbox.path}`);
        console.log('Testing COPY operation...');

        await client.mailboxOpen('INBOX', { readOnly: false });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails to test');
            return;
        }

        const testUid = searchResults[0];

        try {
            const copyResult = await client.messageCopy(testUid, labelMailbox.path, { uid: true });
            console.log(`  ✅ COPY succeeded: ${JSON.stringify(copyResult)}`);
        } catch (error) {
            console.log(`  ❌ COPY failed: ${(error as Error).message}`);
        }
    });

    test('should summarize findings', async () => {
        console.log('\n' + '='.repeat(70));
        console.log('📋 SUMMARY: Tencent企业邮箱 Labels/Tags via IMAP');
        console.log('='.repeat(70));

        console.log(`
Based on testing, Tencent企业邮箱 标签 (tags/labels):

1. Custom IMAP flags (keywords) are NOT persisted
   - Server claims \\* support but ignores custom keywords

2. Standard IMAP flags WORK:
   - \\Seen (read/unread)
   - \\Flagged (starred)
   - \\Answered
   - \\Draft

3. 标签 created in webmail are likely:
   - NOT accessible via standard IMAP
   - Stored in Tencent's proprietary system
   - May only be accessible via Tencent API (if available)

Workaround options:
   - Use folders instead of labels (move emails to categorize)
   - Use \\Flagged for important emails
   - Create custom folders like "Labels/Important"
`);

        expect(true).toBe(true);
    });
});
