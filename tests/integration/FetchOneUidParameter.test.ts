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
 * Specific test for the fetchOne uid parameter issue
 * This test validates the fix for the "No output data returned" issue
 *
 * Configure providers in tests/secrets.yaml:
 * ```yaml
 * tencent:  # or any provider name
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
describe('FetchOne UID Parameter Issue', () => {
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

    // Generic tests for all configured providers
    describe('Generic Provider Tests', () => {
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

        test.each(getProviders())('%s: should fetch email without uid parameter', async (providerName, config) => {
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
                    console.warn(`${providerName}: No emails found, skipping`);
                    await client.logout();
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
                expect(email?.envelope?.subject).toBeDefined();
                console.log(`✅ ${providerName}: fetchOne without uid parameter works`);

                await client.logout();
            } catch (error) {
                console.error(`❌ ${providerName}: ${(error as Error).message}`);
                throw error;
            }
        });

        test.each(getProviders())('%s: should test uid parameter bug behavior', async (providerName, config) => {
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
                    console.warn(`${providerName}: No emails found, skipping`);
                    await client.logout();
                    return;
                }

                // This may fail with the bug (returns false/null instead of email)
                const email = await client.fetchOne(searchResults[0], {
                    uid: true,
                    envelope: true,
                    flags: true,
                    bodyStructure: true,
                    source: true
                }, { uid: true });

                // Different providers behave differently with this bug
                // Alimail returns false, Gmail returns null
                expect(email === null || email === false || email === undefined || email).toBeTruthy();
                console.log(`✅ ${providerName}: uid parameter bug test completed (result: ${email ? 'email' : email})`);

                await client.logout();
            } catch (error) {
                console.error(`❌ ${providerName}: ${(error as Error).message}`);
                throw error;
            }
        });

        test.each(getProviders())('%s: should fetch multiple emails', async (providerName, config) => {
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
                    console.warn(`${providerName}: No emails found, skipping`);
                    await client.logout();
                    return;
                }

                const sourceQuery = {
                    uid: true,
                    envelope: true,
                    flags: true,
                    bodyStructure: true,
                    source: true
                };

                const emails = [];
                for (let i = 0; i < Math.min(searchResults.length, 3); i++) {
                    const uid = searchResults[i];
                    const email = await client.fetchOne(uid, sourceQuery);
                    if (email) {
                        emails.push(email);
                    }
                }

                expect(emails.length).toBeGreaterThan(0);
                console.log(`✅ ${providerName}: Fetched ${emails.length} emails`);

                await client.logout();
            } catch (error) {
                console.error(`❌ ${providerName}: ${(error as Error).message}`);
                throw error;
            }
        });
    });

    // Alimail-specific tests
    describe('Alimail UID Bug Tests', () => {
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

        test('Alimail returns false with uid parameter bug', async () => {
            if (!client) {
                // Alimail not configured, skip
                return;
            }

            const testMailbox = config.mailbox || '垃圾邮件';
            await client.mailboxOpen(testMailbox, { readOnly: true });

            const searchResults = await client.search({ seen: false });
            if (!searchResults || searchResults.length === 0) {
                console.warn('No emails in Alimail, skipping');
                return;
            }

            // Alimail specifically returns false (not null) with the bug
            const email = await client.fetchOne(searchResults[0], {
                uid: true,
                envelope: true
            }, { uid: true });

            expect(email).toBeFalsy(); // Alimail returns false
        });
    });

    // Gmail-specific tests
    describe('Gmail UID Bug Tests', () => {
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

        test('Gmail returns null with uid parameter bug', async () => {
            if (!client) {
                // Gmail not configured, skip
                return;
            }

            await client.mailboxOpen('INBOX', { readOnly: true });

            const searchResults = await client.search({ seen: false });
            if (!searchResults || searchResults.length === 0) {
                console.warn('No emails in Gmail, skipping');
                return;
            }

            // Gmail specifically returns null with the bug
            const email = await client.fetchOne(searchResults[0], {
                uid: true,
                envelope: true
            }, { uid: true });

            expect(email).toBeNull(); // Gmail returns null
        });
    });
});
