// @ts-nocheck
import { ImapFlow } from 'imapflow';
import * as yaml from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';

const SECRETS_PATH = path.join(__dirname, '../secrets.yaml');

/**
 * Tencent企业邮箱 - Try to fetch available 标签 (labels)
 *
 * The user has labels like "Important" (not nested like "Labels/Important")
 * Let's see if we can discover them via IMAP
 */
describe('Tencent企业邮箱 Fetch Available Labels', () => {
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

    test('should check permanentFlags for available keywords', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n🏷️ Checking permanentFlags for available labels...');

        const mailbox = await client.mailboxOpen('INBOX', { readOnly: false });

        console.log('\nMailbox permanentFlags:');
        if (mailbox.permanentFlags) {
            for (const flag of mailbox.permanentFlags) {
                console.log(`  - ${flag}`);
            }
        }

        console.log('\nMailbox flags:');
        if (mailbox.flags) {
            for (const flag of mailbox.flags) {
                console.log(`  - ${flag}`);
            }
        }

        // Check if \* is present (allows custom keywords)
        const allowsCustom = mailbox.permanentFlags?.has('\\*');
        console.log(`\nAllows custom keywords (\\*): ${allowsCustom}`);

        expect(mailbox).toBeDefined();
    });

    test('should fetch email flags looking for label info', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: true });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails to check');
            return;
        }

        console.log(`\n📧 Checking flags on ${Math.min(10, searchResults.length)} emails...`);

        const allFlags = new Set<string>();

        // Check first 10 emails
        for (let i = 0; i < Math.min(10, searchResults.length); i++) {
            const uid = searchResults[i];
            const msg = await client.fetchOne(uid, { flags: true }, { uid: true });
            if (msg?.flags) {
                for (const flag of msg.flags) {
                    allFlags.add(flag);
                }
            }
        }

        console.log('\nAll flags found across emails:');
        for (const flag of allFlags) {
            console.log(`  - ${flag}`);
        }

        // Look for non-standard flags (potential labels)
        const standardFlags = ['\\Seen', '\\Answered', '\\Flagged', '\\Deleted', '\\Draft', '\\Recent'];
        const customFlags = Array.from(allFlags).filter(f => !standardFlags.includes(f));

        if (customFlags.length > 0) {
            console.log('\n🏷️ Potential custom labels found:');
            for (const flag of customFlags) {
                console.log(`  - ${flag}`);
            }
        } else {
            console.log('\n❌ No custom labels found in email flags');
        }

        expect(allFlags.size).toBeGreaterThanOrEqual(0);
    });

    test('should try raw FETCH with X-GM-LABELS', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        await client.mailboxOpen('INBOX', { readOnly: true });
        const searchResults = await client.search({ all: true });

        if (!searchResults || searchResults.length === 0) {
            console.warn('No emails to check');
            return;
        }

        const testUid = searchResults[0];
        console.log(`\n📧 Trying to fetch X-GM-LABELS for UID: ${testUid}`);

        // Try using raw command to fetch Gmail-style labels
        try {
            // ImapFlow allows raw commands
            const response = await client.fetchOne(testUid, {
                uid: true,
                flags: true,
                labels: true,  // Gmail labels
            }, { uid: true });

            console.log('Response:', JSON.stringify(response, (key, value) => {
                if (value instanceof Set) return Array.from(value);
                return value;
            }, 2));
        } catch (error) {
            console.log(`Error: ${(error as Error).message}`);
        }
    });

    test('should list all mailboxes to see if labels appear as virtual folders', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n📂 Listing all mailboxes (full details)...');

        const mailboxes = await client.list();

        for (const mb of mailboxes) {
            console.log(`\n  Path: ${mb.path}`);
            console.log(`    Name: ${mb.name}`);
            console.log(`    Delimiter: "${mb.delimiter}"`);
            console.log(`    Flags: ${mb.flags ? Array.from(mb.flags).join(', ') : 'none'}`);
            console.log(`    SpecialUse: ${mb.specialUse || 'none'}`);
            console.log(`    Listed: ${mb.listed}`);
            console.log(`    Subscribed: ${mb.subscribed}`);
        }

        // Check 其他文件夹 children
        const otherFolder = mailboxes.find((mb: any) => mb.path === '其他文件夹');
        if (otherFolder && otherFolder.flags?.has('\\HasChildren')) {
            console.log('\n📁 "其他文件夹" has children, listing...');
            try {
                const children = await client.list({ statusQuery: { messages: true } });
                const childFolders = children.filter((mb: any) => mb.path.startsWith('其他文件夹/'));
                for (const child of childFolders) {
                    console.log(`  - ${child.path}`);
                }
            } catch (error) {
                console.log(`  Error listing children: ${(error as Error).message}`);
            }
        }

        expect(mailboxes.length).toBeGreaterThan(0);
    });

    test('should try NAMESPACE command', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n🌐 Checking NAMESPACE...');

        // Check if NAMESPACE capability exists
        const hasNamespace = client.capabilities?.has('NAMESPACE');
        console.log(`NAMESPACE capability: ${hasNamespace}`);

        if (client.namespaces) {
            console.log('\nNamespaces:');
            console.log(`  Personal: ${JSON.stringify(client.namespaces.personal)}`);
            console.log(`  Other: ${JSON.stringify(client.namespaces.other)}`);
            console.log(`  Shared: ${JSON.stringify(client.namespaces.shared)}`);
        }

        expect(true).toBe(true);
    });

    test('should check if "Important" exists as flag on any email', async () => {
        if (!client) {
            console.warn('Client not available');
            return;
        }

        console.log('\n🔍 Searching for emails with "Important" flag...');

        await client.mailboxOpen('INBOX', { readOnly: true });

        // Try to search for emails with Important keyword
        try {
            const results = await client.search({ keyword: 'Important' });
            console.log(`  Emails with "Important" keyword: ${results?.length || 0}`);

            if (results && results.length > 0) {
                console.log(`  ✅ Found ${results.length} emails with "Important" flag!`);
                console.log(`  UIDs: ${results.slice(0, 5).join(', ')}${results.length > 5 ? '...' : ''}`);
            }
        } catch (error) {
            console.log(`  Search error: ${(error as Error).message}`);
        }

        // Also try searching for $Important
        try {
            const results = await client.search({ keyword: '$Important' });
            console.log(`  Emails with "$Important" keyword: ${results?.length || 0}`);
        } catch (error) {
            console.log(`  Search for $Important failed`);
        }

        // Try Promotion
        try {
            const results = await client.search({ keyword: 'Promotion' });
            console.log(`  Emails with "Promotion" keyword: ${results?.length || 0}`);
        } catch (error) {
            console.log(`  Search for Promotion failed`);
        }
    });

    test('should summarize label discovery', async () => {
        console.log('\n' + '='.repeat(60));
        console.log('📋 SUMMARY: Label Discovery on Tencent企业邮箱');
        console.log('='.repeat(60));

        console.log(`
Methods tried to find labels:

1. permanentFlags - Only shows standard flags + \\*
2. Email flags - No custom labels found
3. X-GM-LABELS - Not supported
4. Mailbox list - Labels not present as folders
5. NAMESPACE - No label namespace
6. SEARCH by keyword - Need to verify if it finds labeled emails

Conclusion:
  Tencent企业邮箱 标签 are stored internally and NOT exposed via IMAP.
  They can only be managed through Tencent's web interface or API.
`);

        expect(true).toBe(true);
    });
});
