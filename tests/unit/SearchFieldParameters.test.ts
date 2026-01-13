/**
 * Unit Tests for SearchFieldParameters
 *
 * Tests the mailbox path handling utilities
 * Note: IMAP connection tests are in integration tests
 */

// @ts-nocheck
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import {
  getMailboxPathFromNodeParameter,
  getMailboxPathsFromNodeParameter,
  getAllMailboxes,
} from '../../nodes/Imap/utils/SearchFieldParameters';
import { createMockExecuteFunctions, createMockImapClient } from '../setup';

describe('SearchFieldParameters', () => {
  let mockExecuteFunctions: any;
  let mockImapClient: any;

  beforeEach(() => {
    mockExecuteFunctions = createMockExecuteFunctions();
    mockImapClient = createMockImapClient();
  });

  describe('getMailboxPathFromNodeParameter', () => {
    it('should return mailbox path from node parameter', () => {
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe('INBOX');
    });

    it('should return empty string for invalid parameter', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue(null);
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe('');
    });

    it('should handle Chinese mailbox names correctly', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ value: '重要邮件' });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe('重要邮件');
    });

    it('should handle nested mailbox paths', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ value: 'INBOX/Subfolder' });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe('INBOX/Subfolder');
    });

    it('should handle special characters in mailbox names', () => {
      const specialMailbox = 'Test & Special Characters';
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ value: specialMailbox });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe(specialMailbox);
    });

    it('should handle very long mailbox names', () => {
      const longMailboxName = 'A'.repeat(1000);
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ value: longMailboxName });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe(longMailboxName);
    });

    it('should handle Unicode mailbox names', () => {
      const unicodeMailbox = '📧 Emoji Mailbox 🎉';
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ value: unicodeMailbox });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe(unicodeMailbox);
    });

    it('should handle empty mailbox names', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ value: '' });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe('');
    });

    it('should return empty string when value property is missing', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ mode: 'list' });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe('');
    });

    it('should handle getNodeParameter throwing error', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn().mockImplementation(() => {
        throw new Error('Parameter not found');
      });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe('');
    });
  });

  describe('getMailboxPathsFromNodeParameter', () => {
    it('should return single mailbox path', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn()
        .mockReturnValueOnce({ value: 'INBOX' })
        .mockReturnValueOnce(null);

      const result = getMailboxPathsFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toEqual(['INBOX']);
    });

    it('should return multiple mailbox paths', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn()
        .mockReturnValueOnce({ value: 'INBOX' })
        .mockReturnValueOnce(['INBOX', '重要邮件', '垃圾邮件']);

      const result = getMailboxPathsFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toEqual(['INBOX', '重要邮件', '垃圾邮件']);
    });

    it('should return empty array for ALL mailboxes (null values)', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn()
        .mockReturnValueOnce(null)
        .mockReturnValueOnce(null);

      const result = getMailboxPathsFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toEqual([]);
    });

    it('should filter out empty mailbox names', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn()
        .mockReturnValueOnce({ value: 'INBOX' })
        .mockReturnValueOnce(['INBOX', '', '重要邮件', null, '垃圾邮件', '  ']);

      const result = getMailboxPathsFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toEqual(['INBOX', '重要邮件', '垃圾邮件']);
    });

    it('should return empty array when both primary and multiple are empty', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn()
        .mockReturnValueOnce({ value: '' })
        .mockReturnValueOnce([]);

      const result = getMailboxPathsFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toEqual([]);
    });

    it('should trim whitespace from mailbox names', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn()
        .mockReturnValueOnce({ value: 'INBOX' })
        .mockReturnValueOnce(['  INBOX  ', ' 重要邮件 ']);

      const result = getMailboxPathsFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toEqual(['INBOX', '重要邮件']);
    });

    it('should handle error gracefully', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn().mockImplementation(() => {
        throw new Error('Parameter error');
      });
      mockExecuteFunctions.logger = { warn: jest.fn() };

      const result = getMailboxPathsFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toEqual([]);
    });
  });

  describe('getAllMailboxes', () => {
    it('should get all mailboxes from client', async () => {
      const result = await getAllMailboxes(mockExecuteFunctions as any, mockImapClient);
      expect(result).toEqual(['INBOX', '重要邮件']);
    });

    it('should handle client errors and fallback to INBOX', async () => {
      mockImapClient.list = jest.fn().mockRejectedValue(new Error('Client error'));
      mockExecuteFunctions.logger = { warn: jest.fn() };
      const result = await getAllMailboxes(mockExecuteFunctions as any, mockImapClient);
      expect(result).toEqual(['INBOX']);
    });

    it('should handle non-array response and fallback to INBOX', async () => {
      mockImapClient.list = jest.fn().mockResolvedValue(null);
      mockExecuteFunctions.logger = { warn: jest.fn() };
      const result = await getAllMailboxes(mockExecuteFunctions as any, mockImapClient);
      expect(result).toEqual(['INBOX']);
    });

    it('should handle empty mailbox array', async () => {
      mockImapClient.list = jest.fn().mockResolvedValue([]);
      const result = await getAllMailboxes(mockExecuteFunctions as any, mockImapClient);
      expect(result).toEqual([]);
    });

    it('should extract path from mailbox objects', async () => {
      mockImapClient.list = jest.fn().mockResolvedValue([
        { path: 'INBOX', delimiter: '/' },
        { path: 'Sent', delimiter: '/' },
        { path: 'Drafts', delimiter: '/' },
      ]);
      const result = await getAllMailboxes(mockExecuteFunctions as any, mockImapClient);
      expect(result).toEqual(['INBOX', 'Sent', 'Drafts']);
    });
  });

  describe('Edge Cases', () => {
    it('should handle undefined context logger', async () => {
      delete mockExecuteFunctions.logger;
      mockImapClient.list = jest.fn().mockRejectedValue(new Error('Test error'));
      const result = await getAllMailboxes(mockExecuteFunctions as any, mockImapClient);
      expect(result).toEqual(['INBOX']);
    });

    it('should handle deeply nested mailbox paths', () => {
      const deepPath = 'INBOX/Level1/Level2/Level3/Level4';
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ value: deepPath });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe(deepPath);
    });

    it('should handle mailbox paths with dots', () => {
      const dottedPath = 'INBOX.Subfolder.Deep';
      mockExecuteFunctions.getNodeParameter = jest.fn().mockReturnValue({ value: dottedPath });
      const result = getMailboxPathFromNodeParameter(mockExecuteFunctions as any, 0);
      expect(result).toBe(dottedPath);
    });

    it('should handle non-string mailbox values in multipleMailboxes', () => {
      mockExecuteFunctions.getNodeParameter = jest.fn()
        .mockReturnValueOnce({ value: 'INBOX' })
        .mockReturnValueOnce(['INBOX', 123, { path: 'Test' }, '重要邮件']);

      const result = getMailboxPathsFromNodeParameter(mockExecuteFunctions as any, 0);
      // Only string values should be kept
      expect(result).toEqual(['INBOX', '重要邮件']);
    });
  });
});
