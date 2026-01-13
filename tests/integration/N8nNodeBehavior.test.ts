// @ts-nocheck
import { ImapFlow } from 'imapflow';
import * as yaml from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';

const SECRETS_PATH = path.join(__dirname, '../secrets.yaml');

/**
 * Provider-specific default mailboxes
 */
const DEFAULT_MAILBOXES: Record<string, string> = {
    alimail: '垃圾邮件',
    gmail: 'INBOX',
    tencent: 'INBOX',
    qq: 'INBOX',
    outlook: 'INBOX',
    '163': 'INBOX'
};

/**
 * N8N Node Behavior Integration Tests
 * Tests the complete n8n node execution flow across all configured providers
 *
 * Configure providers in tests/secrets.yaml:
 * ```yaml
 * tencent:  # or any name you want
 *   host: imap.exmail.qq.com:993
 *   user: your@email.com
 *   password: your-password
 *   mailbox: INBOX  # optional
 *
 * alimail:  # optional
 *   host: imap.qiye.aliyun.com:993
 *   user: your@domain.com
 *   password: your-password
 *   mailbox: 垃圾邮件
 *
 * gmail:  # optional
 *   host: imap.gmail.com:993
 *   user: your@gmail.com
 *   password: your-app-password
 * ```
 */
describe('N8N Node Behavior Tests', () => {
    jest.setTimeout(60000);
    let secrets: any = {};

    beforeAll(() => {
        try {
            const secretsFile = fs.readFileSync(SECRETS_PATH, 'utf8');
            secrets = yaml.load(secretsFile) || {};
        } catch (error) {
            console.warn('secrets.yaml not found, skipping integration tests');
        }
    });

    // Helper to get all providers
    const getProviders = () => {
        try {
            const secretsFile = fs.readFileSync(SECRETS_PATH, 'utf8');
            const secrets = yaml.load(secretsFile) || {};
            const providers = Object.entries(secrets).filter(([_, config]: [string, any]) =>
                config && config.host && config.user && config.password
            );
            return providers.length > 0 ? providers : [['no-provider', null]];
        } catch {
            return [['no-provider', null]];
        }
    };

    // Run n8n simulation tests for all configured providers
    describe('N8N Node Simulation', () => {
        test.each(getProviders())('%s: should simulate n8n node execution flow', async (providerName, config) => {
            if (providerName === 'no-provider' || !config) {
                console.warn('No providers configured, skipping test');
                return;
            }

            const testMailbox = config.mailbox || DEFAULT_MAILBOXES[providerName.toLowerCase()] || 'INBOX';
            const [host, port] = config.host.split(':');

            const client = new ImapFlow({
                host: host,
                port: parseInt(port) || 993,
                secure: true,
                auth: { user: config.user, pass: config.password },
                logger: false
            });

            try {
                await client.connect();
                console.log(`✅ ${providerName}: Connected`);

                // Simulate n8n node parameters
                const mailboxPath = testMailbox;
                const searchObject = { seen: false };
                const limit = 8;

                // Step 1: Open mailbox
                await client.mailboxOpen(mailboxPath, { readOnly: true });
                expect(client.mailbox).toBeDefined();

                // Step 2: Build fetch query (like n8n does)
                const fetchQuery = {
                    uid: true,
                    envelope: true,
                    flags: true,
                    bodyStructure: true,
                    source: true
                };

                // Step 3: Server-side search
                const searchResults = await client.search(searchObject);
                expect(searchResults).toBeDefined();

                if (!searchResults || searchResults.length === 0) {
                    console.warn(`${providerName}: No emails found, skipping remaining tests`);
                    await client.logout();
                    return;
                }

                // Step 4: Individual email fetching (with fix - no uid parameter)
                const emailsList = [];
                let totalCount = 0;

                for (const uid of searchResults) {
                    if (totalCount >= limit) break;

                    try {
                        const email = await client.fetchOne(uid, fetchQuery);
                        if (email) {
                            (email as any).mailboxPath = mailboxPath;
                            emailsList.push(email);
                            totalCount++;
                        }
                    } catch (fetchError) {
                        console.warn(`${providerName}: Failed to fetch UID ${uid}: ${(fetchError as Error).message}`);
                    }
                }

                expect(emailsList.length).toBeGreaterThan(0);

                // Step 5: Email processing (like n8n does)
                const returnData = [];
                for (const email of emailsList) {
                    const item_json = {
                        seq: email.seq,
                        uid: email.uid,
                        mailboxPath: (email as any).mailboxPath,
                        envelope: email.envelope,
                        labels: email.flags,
                        size: email.size
                    };

                    if (email.source) {
                        (item_json as any).hasSource = true;
                        (item_json as any).sourceLength = email.source.length;
                    }

                    returnData.push({ json: item_json });
                }

                expect(returnData.length).toBeGreaterThan(0);
                expect(returnData[0].json.uid).toBeDefined();
                expect(returnData[0].json.envelope).toBeDefined();

                console.log(`✅ ${providerName}: N8N simulation completed with ${returnData.length} emails`);

                await client.logout();
            } catch (error) {
                console.error(`❌ ${providerName}: ${(error as Error).message}`);
                throw error;
            }
        });

        test.each(getProviders())('%s: should handle search with no results gracefully', async (providerName, config) => {
            if (providerName === 'no-provider' || !config) {
                console.warn('No providers configured, skipping test');
                return;
            }

            const testMailbox = config.mailbox || DEFAULT_MAILBOXES[providerName.toLowerCase()] || 'INBOX';
            const [host, port] = config.host.split(':');

            const client = new ImapFlow({
                host: host,
                port: parseInt(port) || 993,
                secure: true,
                auth: { user: config.user, pass: config.password },
                logger: false
            });

            try {
                await client.connect();
                await client.mailboxOpen(testMailbox, { readOnly: true });

                // Search for something that likely won't exist
                const searchResults = await client.search({
                    seen: false,
                    from: 'nonexistent@example.com'
                });

                expect(searchResults).toBeDefined();
                // Different providers may return false or empty array
                expect(Array.isArray(searchResults) || searchResults === false).toBe(true);

                console.log(`✅ ${providerName}: Handled empty search gracefully`);

                await client.logout();
            } catch (error) {
                console.error(`❌ ${providerName}: ${(error as Error).message}`);
                throw error;
            }
        });

        test.each(getProviders())('%s: should verify content inclusion', async (providerName, config) => {
            if (providerName === 'no-provider' || !config) {
                console.warn('No providers configured, skipping test');
                return;
            }

            const testMailbox = config.mailbox || DEFAULT_MAILBOXES[providerName.toLowerCase()] || 'INBOX';
            const [host, port] = config.host.split(':');

            const client = new ImapFlow({
                host: host,
                port: parseInt(port) || 993,
                secure: true,
                auth: { user: config.user, pass: config.password },
                logger: false
            });

            try {
                await client.connect();
                await client.mailboxOpen(testMailbox, { readOnly: true });

                const searchResults = await client.search({ seen: false });
                if (!searchResults || searchResults.length === 0) {
                    console.warn(`${providerName}: No emails found, skipping content test`);
                    await client.logout();
                    return;
                }

                const fetchQuery = {
                    uid: true,
                    envelope: true,
                    flags: true,
                    bodyStructure: true,
                    source: true
                };

                const email = await client.fetchOne(searchResults[0], fetchQuery);
                expect(email).toBeDefined();
                expect(email?.source).toBeDefined();
                expect(email?.source?.length).toBeGreaterThan(0);

                console.log(`✅ ${providerName}: Content inclusion verified (${email?.source?.length} bytes)`);

                await client.logout();
            } catch (error) {
                console.error(`❌ ${providerName}: ${(error as Error).message}`);
                throw error;
            }
        });
    });

    // Provider-specific N8N behavior tests
    describe('Alimail N8N Behavior', () => {
        let client: ImapFlow;
        let config: any;

        beforeAll(async () => {
            config = secrets?.alimail;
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
            } catch {
                client = null as any;
            }
        });

        afterAll(async () => {
            if (client) {
                try { await client.logout(); } catch {}
            }
        });

        test('should handle Alimail false return for empty search', async () => {
            if (!client) {
                // Alimail not configured, skip
                return;
            }

            const testMailbox = config.mailbox || '垃圾邮件';
            await client.mailboxOpen(testMailbox, { readOnly: true });

            // Alimail may return false instead of empty array
            const searchResults = await client.search({
                seen: false,
                from: 'definitely-nonexistent@example.com'
            });

            // N8N node should handle both false and empty array
            const resultsArray = searchResults === false ? [] : searchResults;
            expect(Array.isArray(resultsArray)).toBe(true);
        });
    });

    describe('Gmail N8N Behavior', () => {
        let client: ImapFlow;
        let config: any;

        beforeAll(async () => {
            config = secrets?.gmail;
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
            } catch {
                client = null as any;
            }
        });

        afterAll(async () => {
            if (client) {
                try { await client.logout(); } catch {}
            }
        });

        test('should handle Gmail labels in search', async () => {
            if (!client) {
                // Gmail not configured, skip
                return;
            }

            await client.mailboxOpen('INBOX', { readOnly: true });

            const searchResults = await client.search({ seen: false });
            expect(searchResults).toBeDefined();
            expect(Array.isArray(searchResults)).toBe(true);
        });
    });

    describe('Tencent N8N Behavior', () => {
        let client: ImapFlow;
        let config: any;

        beforeAll(async () => {
            config = secrets?.tencent || secrets?.qq;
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
            } catch {
                client = null as any;
            }
        });

        afterAll(async () => {
            if (client) {
                try { await client.logout(); } catch {}
            }
        });

        test('should handle Tencent mail search', async () => {
            if (!client) {
                // Tencent not configured, skip
                return;
            }

            const testMailbox = config.mailbox || 'INBOX';
            await client.mailboxOpen(testMailbox, { readOnly: true });

            const searchResults = await client.search({ seen: false });
            expect(searchResults).toBeDefined();
        });

        test('should fetch with full email content from Tencent', async () => {
            if (!client) {
                // Tencent not configured, skip
                return;
            }

            const testMailbox = config.mailbox || 'INBOX';
            await client.mailboxOpen(testMailbox, { readOnly: true });

            const searchResults = await client.search({ seen: false });
            if (!searchResults || searchResults.length === 0) {
                console.warn('No emails in Tencent, skipping');
                return;
            }

            const email = await client.fetchOne(searchResults[0], {
                uid: true,
                envelope: true,
                flags: true,
                bodyStructure: true,
                source: true
            });

            expect(email).toBeDefined();
            expect(email?.envelope).toBeDefined();
            expect(email?.source).toBeDefined();
        });
    });
});
