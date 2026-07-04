# LANraragi MCP Skill

## Overview

Interact with a LANraragi manga/archive library server through MCP tools. LANraragi is a self-hosted manga/comic archive manager. This skill provides **51 tools** covering archive browsing, metadata management, search, categories, tankoubons (collections), file upload, background jobs, and server administration.

## When to Use

- Browsing/searching a LANraragi library
- Reading/updating archive metadata (titles, tags, summaries)
- Uploading new archives to the library
- Organizing archives into categories or tankoubon collections
- Managing reading progress
- Checking server status and statistics
- Queueing thumbnail generation or other background jobs
- Managing the file watcher (Shinobu)

## Prerequisites

- LANraragi server running and accessible (configured via `LRR_URL`)
- MCP server configured with `LRR_URL` pointing to the LANraragi instance
- API Key (optional, via `LRR-API-Key` HTTP header) for authenticated endpoints (marked 🔑)
- File server available for `download_url` (large file uploads)
- For `upload_archive`: file content must be base64-encoded (small files only, <1MB)

## Tool Reference

### Server Info (always start here)

| Tool | Auth | Description |
|------|------|-------------|
| `get_server_info` | | Server version, mode flags, archive count, progress tracking status. **Call this first** to understand capabilities. |

### Search (4 tools)

| Tool | Auth | Description |
|------|------|-------------|
| `search_archives` | | Full search with metadata. Supports wildcards (`*`, `?`), exact matches (`"`), exclusions (`-`), exact tag search (`$`). Filters: `category`, `newonly`, `untaggedonly`, `hidecompleted`. Sort by `title` or `lastread`. |
| `search_archive_ids` | | Same as above but returns only IDs — lighter weight. |
| `search_random` | | Get N random archives from a filter/category. Good for discovery. |
| `clear_search_cache` | 🔑 | Clear the server-side search cache. |

### Archive (18 tools)

| Tool | Auth | Description |
|------|------|-------------|
| `list_archives` | | List all archives with full metadata. |
| `list_untagged_archives` | | Archives without meaningful tags (excludes namespace-only tags). |
| `upload_archive` | 🔑 | **Upload a new archive file.** Provide `filename`, base64-encoded `content`, and optional `title`/`tags`/`summary`/`category_id`. Returns the new archive ID. |
| `get_archive_metadata` | | Get title, tags, summary, page count, progress for one archive. |
| `update_archive_metadata` | 🔑 | **Overwrites** title/tags/summary. Omit fields to preserve. |
| `get_archive_thumbnail` | | Returns thumbnail URL. Use `no_fallback=true` to queue generation. |
| `update_archive_thumbnail` | 🔑 | Change cover thumbnail to a specific page. |
| `generate_page_thumbnails` | | Queue Minion job to generate all page thumbnails. Track with `get_job_status`. |
| `get_archive_categories` | | Which categories contain this archive. |
| `get_archive_tankoubons` | | Which tankoubons contain this archive. |
| `extract_archive` | | Get URLs for all pages. Triggers extraction if needed. |
| `get_archive_page` | | Get URL for a specific page image. |
| `download_archive` | | Get download URL for the archive file. |
| `update_archive_progress` | 🔑 | Set reading progress (page number). Only works if server tracks progress. |
| `clear_archive_new_flag` | 🔑 | Remove the "New!" flag from an archive. |
| `delete_archive` | 🔑 | **Irreversible.** Delete archive file and metadata. Ask user first. |
| `add_archive_toc` | 🔑 | Add a chapter/section entry to the table of contents. |
| `remove_archive_toc` | 🔑 | Remove a TOC entry by page number. |

### Database (1 tool)

| Tool | Auth | Description |
|------|------|-------------|
| `get_tag_stats` | | Tag prevalence statistics across the library. Filter by `minweight`, hide excluded namespaces. |

### Category (7 tools)

| Tool | Auth | Description |
|------|------|-------------|
| `list_categories` | | All categories (static and dynamic). |
| `get_category` | | Details of one category. |
| `create_category` | 🔑 | Create static (manual) or dynamic (search-based) category. |
| `update_category` | 🔑 | Rename, change search predicate, toggle pinned. |
| `delete_category` | 🔑 | Delete category (archives unaffected). |
| `add_archive_to_category` | 🔑 | Add archive to a static category. |
| `remove_archive_from_category` | 🔑 | Remove archive from a category. |

### Tankoubon (10 tools)

Tankoubons group multiple archives into one continuous reading experience (e.g., chapter collections).

| Tool | Auth | Description |
|------|------|-------------|
| `list_tankoubons` | | Paginated list of all tankoubons. |
| `get_tankoubon` | | Details: archives list, metadata, global progress. |
| `create_tankoubon` | 🔑 | Create new or rename existing. |
| `update_tankoubon` | 🔑 | Update metadata (name, summary, tags) and/or archive contents. |
| `delete_tankoubon` | 🔑 | Remove tankoubon (archives preserved). |
| `add_archive_to_tankoubon` | 🔑 | Append archive to end of tankoubon. |
| `remove_archive_from_tankoubon` | 🔑 | Remove archive from tankoubon. |
| `get_tankoubon_thumbnail` | | Cover thumbnail URL. |
| `update_tankoubon_thumbnail` | 🔑 | Set cover by global page number. |
| `update_tankoubon_progress` | | Update reading progress (global page number across all archives). |

### Shinobu — File Watcher (4 tools)

| Tool | Auth | Description |
|------|------|-------------|
| `get_shinobu_status` | 🔑 | Is the file watcher alive? PID? |
| `stop_shinobu` | 🔑 | Stop watching for new files. |
| `restart_shinobu` | 🔑 | Restart the watcher. |
| `rescan_shinobu` | 🔑 | Full filesystem rescan (deletes internal file map first). |

### Minion — Job Queue (3 tools)

| Tool | Auth | Description |
|------|------|-------------|
| `get_job_status` | | Check status (`inactive`/`active`/`finished`/`failed`) of a background job. |
| `get_job_detail` | 🔑 | Detailed job info (for plugin runs, URL downloads). |
| `queue_job` | 🔑 | Manually queue a job. Types: `thumbnail_task`, `page_thumbnails`, `regen_all_thumbnails`, `find_duplicates`, `build_stat_hashes`, `download_url`, `run_plugin`. |

### Misc (4 tools)

| Tool | Auth | Description |
|------|------|-------------|
| `get_server_info` | | Server version, modes, stats. |
| `download_url` | 🔑 | Download a file from a URL directly to the LANraragi server. The LRR server fetches the file itself — **use this for large files** that can't be base64'd over MCP. Point to a file server with proper `Content-Disposition` headers. Returns a job ID; track with `get_job_status`. |
| `regen_thumbnails` | 🔑 | Queue thumbnail regeneration. By default only missing; `force=true` for all. |
| `clean_temp_folder` | 🔑 | Clean server temp folder, report new size. |

## NOT Available

These LANraragi features are intentionally not exposed via this MCP server:

| Feature | Reason |
|---------|--------|
| Plugin management (list/use/queue plugins) | Not included |
| Database backup/clean/drop | Dangerous operations excluded |
| Bookmark link management | Not included |
| Stamps (page annotations) | Not included |
| Prometheus metrics | Not useful for MCP agents |

## Common Workflows

### 1. Discover what's available
```
get_server_info → understand version, archive count, modes
list_categories → see existing organization
get_tag_stats → understand tag landscape
```

### 2. Find something to read
```
search_random → get random suggestions
search_archives → find by tag/keyword
list_tankoubons → browse collections
```

### 3. Upload a new archive

**Small files (<1MB):** Use `upload_archive` with base64 content:
```
upload_archive(filename="manga.zip", content="<base64>", title="My Manga", tags="artist:someone, language:english")
```

**Large files:** Place file on an HTTP file server, then use `download_url`:
```
# First, put the file on a file server accessible to LRR
# Then submit the download job:

download_url(url="http://fileserver/filename.pdf", catid="SET_XXXXXXXXXX")
# Track progress:
get_job_status(jobid=<returned_job_id>)
```

### 4. Organize archives
```
get_archive_metadata → check current tags
update_archive_metadata → fix/improve tags and title
create_category → make a new category
add_archive_to_category → organize
```

### 5. Manage reading
```
update_archive_progress → mark page (requires server-side progress tracking)
update_tankoubon_progress → mark progress across a collection
clear_archive_new_flag → remove "New!" indicator
```

### 6. Generate thumbnails
```
generate_page_thumbnails → queue for one archive
get_job_status → track progress
regen_thumbnails → rebuild all missing (or force=true for all)
```

## Important Notes

- **Archive IDs** are 40-character SHA1 hashes
- **Category IDs** are 14 characters (format: `SET_XXXXXXXXXX`)
- **Tankoubon IDs** are 15 characters (format: `TANK_XXXXXXXXXX`)
- **`update_archive_metadata`** overwrites — omit fields you don't want to change
- **`delete_archive`** is irreversible — always ask user confirmation
- **`update_archive_progress`** only works when `server_tracks_progress: true` (check with `get_server_info`)
- **`upload_archive`** is for small files (<1MB). Use `download_url` for anything larger — put the file on any HTTP server LRR can reach.
- **File server** must return `Content-Disposition: attachment; filename=...` header for `download_url` to work. Use short ASCII filenames to avoid header encoding issues.
- **🔑 tools** return errors if no API Key is configured (set via `LRR-API-Key` HTTP header or `LRR_API_KEY` env var)
- Tags are comma-separated strings (e.g., `"parody:one piece, character:luffy, language:english"`)
- Search supports special syntax: `"exact phrase"`, `-exclude`, `tag$` (exact tag), `*` wildcard
