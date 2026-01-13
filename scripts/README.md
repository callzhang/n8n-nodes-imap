# Scripts

Development and utility scripts for the n8n IMAP Enhanced node.

## Docker Development

Run n8n locally with custom node mounted (no npm publish needed).

| Script | Command | Description |
| ------ | ------- | ----------- |
| `docker-dev.sh` | `npm run docker:dev` | Build + start n8n with custom node |
| | `npm run docker:dev:reload` | Build + restart (fast) |
| | `npm run docker:dev:restart` | Build + recreate container |
| | `npm run docker:dev:upgrade` | Pull latest n8n + rebuild |
| | `npm run docker:dev:stop` | Stop container |
| | `npm run docker:prod` | Start vanilla n8n |
| | `npm run docker:prod:upgrade` | Upgrade vanilla n8n |
| | `npm run docker:logs` | View logs |
| | `npm run docker:status` | Show status |

**Quick start:**
```bash
npm run docker:dev           # First time
npm run docker:dev:reload    # After code changes
```

**Dev node appears as `n8n-nodes-imap-enhanced-dev`** - separate from installed version.

## Testing

| Script | Command | Description |
| ------ | ------- | ----------- |
| `run-tests.js` | `npm run test:run` | Run test suite with provider selection |
| `test-results-processor.js` | - | Process and format Jest test results |

## Config Files

| File | Description |
| ---- | ----------- |
| `package.dev.json` | Dev node package.json (different name to avoid conflicts) |

## Data Persistence

Docker uses volume `n8n_data` - persists across restarts and upgrades.

**Backup:**
```bash
docker run --rm -v n8n_data:/data -v $(pwd):/backup alpine tar czf /backup/n8n-backup.tar.gz /data
```

**Restore:**
```bash
docker run --rm -v n8n_data:/data -v $(pwd):/backup alpine tar xzf /backup/n8n-backup.tar.gz -C /
```
