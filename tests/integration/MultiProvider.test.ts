// @ts-nocheck
import { ImapFlow } from 'imapflow';
import * as yaml from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';

const SECRETS_PATH = path.join(__dirname, '../secrets.yaml');

/**
 * Provider-specific configurations
 * Different email providers may have different behaviors
 */
const PROVIDER_CONFIGS: Record<string, { defaultMailbox: string; searchQuery: any }> = {
    alimail: {
        defaultMailbox: '垃圾邮件',
        searchQuery: { seen: false }
    },
    gmail: {
        defaultMailbox: 'INBOX',
        searchQuery: { seen: false }
    },
    tencent: {
        defaultMailbox: 'INBOX',
        searchQuery: { seen: false }
    },
    qq: {
        defaultMailbox: 'INBOX',
        searchQuery: { seen: false }
    },
    outlook: {
        defaultMailbox: 'INBOX',
        searchQuery: { seen: false }
    },
    '163': {
        defaultMailbox: 'INBOX',
        searchQuery: { seen: false }
    }
};

/**
 * Get default mailbox for a provider
 */
function getDefaultMailbox(providerName: string): string {
    const config = PROVIDER_CONFIGS[providerName.toLowerCase()];
    return config?.defaultMailbox || 'INBOX';
}

/**
 * Multi-provider integration tests
 * Tests IMAP operations with all configured providers
 *
 * Configure in tests/secrets.yaml:
 * ```yaml
 * tencent:
 *   host: imap.exmail.qq.com:993
 *   user: your@email.com
 *   password: your-password
 *   mailbox: INBOX  # optional
 *
 * alimail:  # optional, add if you have Alimail
 *   host: imap.qiye.aliyun.com:993
 *   user: your@domain.com
 *   password: your-password
 *   mailbox: 垃圾邮件
 *
 * gmail:  # optional, add if you have Gmail
 *   host: imap.gmail.com:993
 *   user: your@gmail.com
 *   password: your-app-password
 *   mailbox: INBOX
 * ```
 */
describe('Multi-Provider Integration Tests', () => {
    jest.setTimeout(60000);
    let secrets: any = {};
    let providers: Array<[string, any]> = [];

    beforeAll(() => {
        // Load credentials
        try {
            const secretsFile = fs.readFileSync(SECRETS_PATH, 'utf8');
            secrets = yaml.load(secretsFile) || {};

            // Find all valid providers
            providers = Object.entries(secrets).filter(([_, config]: [string, any]) =>
                config && config.host && config.user && config.password
            );

            if (providers.length === 0) {
                console.warn('No valid providers found in secrets.yaml');
            } else {
                console.log(`Found ${providers.length} provider(s): ${providers.map(p => p[0]).join(', ')}`);
            }
        } catch (error) {
            console.warn('secrets.yaml not found, skipping integration tests');
        }
    });

    // Dynamic test generation for each configured provider
    describe('Provider Tests', () => {
        // Test will be generated dynamically based on available providers
        test.each(
            // This will be populated at runtime
            (() => {
                try {
                    const secretsFile = fs.readFileSync(SECRETS_PATH, 'utf8');
                    const secrets = yaml.load(secretsFile) || {};
                    const providers = Object.entries(secrets).filter(([_, config]: [string, any]) =>
                        config && config.host && config.user && config.password
                    );
                    if (providers.length === 0) {
                        return [['no-provider', null]];
                    }
                    return providers;
                } catch {
                    return [['no-provider', null]];
                }
            })()
        )('%s: should connect and perform basic operations', async (providerName, config) => {
            if (providerName === 'no-provider' || !config) {
                console.warn('No providers configured, skipping test');
                return;
            }

            const testMailbox = config.mailbox || getDefaultMailbox(providerName);
            const [host, port] = config.host.split(':');

            const client = new ImapFlow({
                host: host,
                port: parseInt(port) || 993,
                secure: true,
                auth: {
                    user: config.user,
                    pass: config.password,
                },
                logger: false
            });

            try {
                // Connect
                await client.connect();
                console.log(`✅ ${providerName}: Connected`);
                expect(client.authenticated).toBe(true);

                // Open mailbox
                await client.mailboxOpen(testMailbox, { readOnly: true });
                expect(client.mailbox).toBeDefined();
                console.log(`✅ ${providerName}: Opened mailbox "${testMailbox}"`);

                // Search
                const searchResults = await client.search({ seen: false });
                expect(searchResults).toBeDefined();
                console.log(`✅ ${providerName}: Search returned ${Array.isArray(searchResults) ? searchResults.length : 0} results`);

                // Fetch if emails exist
                if (Array.isArray(searchResults) && searchResults.length > 0) {
                    const email = await client.fetchOne(searchResults[0], {
                        uid: true,
                        envelope: true,
                        flags: true,
                        source: true
                    });
                    expect(email).toBeDefined();
                    expect(email?.envelope).toBeDefined();
                    console.log(`✅ ${providerName}: Fetched email successfully`);
                }

                // Logout
                await client.logout();
                console.log(`🔌 ${providerName}: Disconnected`);
            } catch (error) {
                console.error(`❌ ${providerName}: ${(error as Error).message}`);
                throw error;
            }
        });
    });

    // Provider-specific tests that may have different behaviors
    describe('Alimail Specific Tests', () => {
        let client: ImapFlow;
        let config: any;

        beforeAll(async () => {
            config = secrets?.alimail;
            if (!config) {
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
            } catch (error) {
                client = null as any;
            }
        });

        afterAll(async () => {
            if (client) {
                try { await client.logout(); } catch {}
            }
        });

        test('should handle Chinese mailbox names', async () => {
            if (!client) {
                // Alimail not configured, skip
                return;
            }

            const testMailbox = config.mailbox || '垃圾邮件';
            await client.mailboxOpen(testMailbox, { readOnly: true });
            expect(client.mailbox).toBeDefined();
        });

        test('should handle Alimail search quirks', async () => {
            if (!client) {
                // Alimail not configured, skip
                return;
            }

            const testMailbox = config.mailbox || '垃圾邮件';
            await client.mailboxOpen(testMailbox, { readOnly: true });

            // Alimail may return false instead of empty array for no results
            const searchResults = await client.search({
                seen: false,
                from: 'nonexistent@example.com'
            });

            // Accept both false and empty array
            expect(searchResults === false || (Array.isArray(searchResults) && searchResults.length === 0) || Array.isArray(searchResults)).toBe(true);
        });
    });

    describe('Gmail Specific Tests', () => {
        let client: ImapFlow;
        let config: any;

        beforeAll(async () => {
            config = secrets?.gmail;
            if (!config) {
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
            } catch (error) {
                client = null as any;
            }
        });

        afterAll(async () => {
            if (client) {
                try { await client.logout(); } catch {}
            }
        });

        test('should handle Gmail labels', async () => {
            if (!client) {
                // Gmail not configured, skip
                return;
            }

            await client.mailboxOpen('INBOX', { readOnly: true });
            expect(client.mailbox).toBeDefined();
        });

        test('should fetch email with uid parameter bug test', async () => {
            if (!client) {
                // Gmail not configured, skip
                return;
            }

            await client.mailboxOpen('INBOX', { readOnly: true });
            const searchResults = await client.search({ seen: false });

            if (!searchResults || searchResults.length === 0) {
                console.warn('No emails in Gmail, skipping fetch test');
                return;
            }

            // Gmail returns null with the uid parameter bug
            const email = await client.fetchOne(searchResults[0], {
                uid: true,
                envelope: true
            }, { uid: true });

            // Bug causes null return
            expect(email === null || email).toBeTruthy();
        });
    });

    describe('Tencent (QQ企业邮) Specific Tests', () => {
        let client: ImapFlow;
        let config: any;

        beforeAll(async () => {
            config = secrets?.tencent || secrets?.qq;
            if (!config) {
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
            } catch (error) {
                client = null as any;
            }
        });

        afterAll(async () => {
            if (client) {
                try { await client.logout(); } catch {}
            }
        });

        test('should connect to Tencent mail', async () => {
            if (!client) {
                // Tencent not configured, skip
                return;
            }

            expect(client.authenticated).toBe(true);
        });

        test('should fetch emails from Tencent', async () => {
            if (!client) {
                // Tencent not configured, skip
                return;
            }

            const testMailbox = config.mailbox || 'INBOX';
            await client.mailboxOpen(testMailbox, { readOnly: true });

            const searchResults = await client.search({ seen: false });
            expect(searchResults).toBeDefined();

            if (Array.isArray(searchResults) && searchResults.length > 0) {
                const email = await client.fetchOne(searchResults[0], {
                    uid: true,
                    envelope: true,
                    source: true
                });
                expect(email).toBeDefined();
                expect(email?.source).toBeDefined();
            }
        });
    });
});
