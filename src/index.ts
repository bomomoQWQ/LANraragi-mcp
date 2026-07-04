import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { api, getApiKey } from "./client.js";

// ── helpers ──────────────────────────────────────────────

function text(content: string) {
  return { content: [{ type: "text" as const, text: content }] };
}

function requireKey(): string {
  const key = getApiKey();
  if (!key) throw new Error("LRR_API_KEY not set — this endpoint requires authentication");
  return key;
}

function fmt(obj: unknown): string {
  return JSON.stringify(obj, null, 2);
}

function baseUrl(): string {
  return process.env.LRR_URL || "http://192.168.1.254:3000";
}

// ── shared schemas ───────────────────────────────────────

const archiveId = z.string().describe("40-character SHA1 archive ID");
const categoryId = z.string().describe("14-character category ID");
const tankId = z.string().describe("Tankoubon ID (TANK_XXXXXXXXXX)");

// ── server factory ───────────────────────────────────────

export function createServer(): McpServer {
  const server = new McpServer(
    { name: "lanraragi", version: "1.0.0" },
    { capabilities: { tools: {} } }
  );

  // ═══════════════════════════════════════════════════════
  //  SEARCH  (4 tools)
  // ═══════════════════════════════════════════════════════

  server.registerTool(
    "search_archives",
    {
      description: "Search for archives with full metadata. Supports filters, sorting, pagination, and special search syntax (wildcards, exclusions, exact tag matches).",
      inputSchema: {
        category: categoryId.optional().describe("Restrict search to a category"),
        filter: z.string().optional().describe("Search query with support for wildcards (*, ?), exact matches (\"), exclusions (-), and exact tag search ($)"),
        start: z.number().int().optional().describe("Pagination offset. Use -1 for full unpaged results"),
        sortby: z.enum(["title", "lastread"]).optional().describe("Sort key (default: title)"),
        order: z.enum(["asc", "desc"]).optional().describe("Sort order (default: asc)"),
        newonly: z.boolean().optional().describe("Only show new archives"),
        untaggedonly: z.boolean().optional().describe("Only show untagged archives"),
        hidecompleted: z.boolean().optional().describe("Hide fully read archives"),
        groupby_tanks: z.boolean().optional().describe("Group by Tankoubons (default: true)"),
      },
    },
    async (args) => {
      const { data, status } = await api.get("/search", {
        category: args.category, filter: args.filter, start: args.start,
        sortby: args.sortby, order: args.order, newonly: args.newonly,
        untaggedonly: args.untaggedonly, hidecompleted: args.hidecompleted,
        groupby_tanks: args.groupby_tanks,
      });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "search_archive_ids",
    {
      description: "Search for archives but return only the ordered list of matching archive IDs (no metadata). Lightweight alternative to search_archives.",
      inputSchema: {
        category: categoryId.optional(),
        filter: z.string().optional().describe("Same search syntax as search_archives"),
        start: z.number().int().optional().describe("Pagination offset. Use -1 for full unpaged results"),
        sortby: z.enum(["title", "lastread"]).optional(),
        order: z.enum(["asc", "desc"]).optional(),
        newonly: z.boolean().optional(),
        untaggedonly: z.boolean().optional(),
        hidecompleted: z.boolean().optional(),
        groupby_tanks: z.boolean().optional(),
      },
    },
    async (args) => {
      const { data, status } = await api.get("/search/ids", {
        category: args.category, filter: args.filter, start: args.start,
        sortby: args.sortby, order: args.order, newonly: args.newonly,
        untaggedonly: args.untaggedonly, hidecompleted: args.hidecompleted,
        groupby_tanks: args.groupby_tanks,
      });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "search_random",
    {
      description: "Get randomly selected archives from the given filter/category. Good for discovering new content.",
      inputSchema: {
        category: categoryId.optional(),
        filter: z.string().optional(),
        count: z.number().int().default(5).describe("Number of random archives (default: 5)"),
        newonly: z.boolean().optional(),
        untaggedonly: z.boolean().optional(),
        hidecompleted: z.boolean().optional(),
        groupby_tanks: z.boolean().optional(),
      },
    },
    async (args) => {
      const { data, status } = await api.get("/search/random", {
        category: args.category, filter: args.filter, count: args.count,
        newonly: args.newonly, untaggedonly: args.untaggedonly,
        hidecompleted: args.hidecompleted, groupby_tanks: args.groupby_tanks,
      });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "clear_search_cache",
    {
      description: "[🔑] Discard the cache containing previous user searches.",
      inputSchema: {},
    },
    async () => {
      requireKey();
      const { data, status } = await api.del("/search/cache");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  // ═══════════════════════════════════════════════════════
  //  ARCHIVE  (17 tools)
  // ═══════════════════════════════════════════════════════

  server.registerTool(
    "list_archives",
    {
      description: "List all archives in the database (excludes Tankoubons).",
      inputSchema: {},
    },
    async () => {
      const { data, status } = await api.get("/archives");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "list_untagged_archives",
    {
      description: "List archives that have no meaningful tags (ignores namespace-only tags like parody:, artist:, etc.).",
      inputSchema: {},
    },
    async () => {
      const { data, status } = await api.get("/archives/untagged");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "upload_archive",
    {
      description: "[🔑] Upload an archive file to LANraragi. Provide the file content as base64-encoded data. Returns the new archive ID on success.",
      inputSchema: {
        filename: z.string().describe("Filename for the uploaded archive (e.g. 'manga.zip', 'chapter1.pdf')"),
        content: z.string().describe("Base64-encoded file content"),
        title: z.string().optional().describe("Archive title"),
        tags: z.string().optional().describe("Comma-separated tags"),
        summary: z.string().optional().describe("Archive summary/description"),
        category_id: z.string().optional().describe("Category ID to add the archive to"),
      },
    },
    async ({ filename, content, title, tags, summary, category_id }) => {
      requireKey();
      const fileBuffer = Buffer.from(content, "base64");
      const { data, status } = await api.upload(fileBuffer, filename, {
        title, tags, summary, category_id: category_id,
      });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_archive_metadata",
    {
      description: "Get full metadata (title, tags, summary, page count, progress, etc.) for a specific archive.",
      inputSchema: { id: archiveId },
    },
    async ({ id }) => {
      const { data, status } = await api.get(`/archives/${id}/metadata`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "update_archive_metadata",
    {
      description: "[🔑] Update title, tags, and/or summary for an archive. NOTE: Supplied data OVERWRITES existing data. Omit a field to leave it unchanged.",
      inputSchema: {
        id: archiveId,
        title: z.string().optional().describe("New title"),
        tags: z.string().optional().describe("New comma-separated tags"),
        summary: z.string().optional().describe("New summary"),
      },
    },
    async ({ id, title, tags, summary }) => {
      requireKey();
      const { data, status } = await api.put(`/archives/${id}/metadata`, { query: { title, tags, summary } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_archive_thumbnail",
    {
      description: "Get the cover thumbnail for an archive. Returns the thumbnail URL.",
      inputSchema: {
        id: archiveId,
        no_fallback: z.boolean().optional().describe("Queue thumbnail generation if it doesn't exist (returns job ID)"),
        page: z.number().int().min(0).optional().describe("Page number for thumbnail (default: cover = page 1)"),
      },
    },
    async ({ id, no_fallback, page }) => {
      const params = new URLSearchParams();
      if (no_fallback) params.set("no_fallback", "true");
      if (page !== undefined) params.set("page", String(page));
      const qs = params.toString();
      const url = `${baseUrl()}/api/archives/${id}/thumbnail${qs ? "?" + qs : ""}`;
      return text(`Thumbnail URL: ${url}`);
    }
  );

  server.registerTool(
    "update_archive_thumbnail",
    {
      description: "[🔑] Set the cover thumbnail for an archive using a specific page number.",
      inputSchema: {
        id: archiveId,
        page: z.number().int().optional().describe("Page to use as thumbnail (default: 1)"),
      },
    },
    async ({ id, page }) => {
      requireKey();
      const { data, status } = await api.put(`/archives/${id}/thumbnail`, { query: { page } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "generate_page_thumbnails",
    {
      description: "Generate thumbnails for every page of an archive. Runs as a background Minion job. Use get_job_status to track progress.",
      inputSchema: {
        id: archiveId,
        force: z.boolean().optional().describe("Force regeneration even if thumbnails exist"),
      },
    },
    async ({ id, force }) => {
      const { data, status } = await api.post(`/archives/${id}/files/thumbnails`, { query: { force } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_archive_categories",
    {
      description: "Get all categories that contain this archive.",
      inputSchema: { id: archiveId },
    },
    async ({ id }) => {
      const { data, status } = await api.get(`/archives/${id}/categories`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_archive_tankoubons",
    {
      description: "Get all Tankoubons that contain this archive.",
      inputSchema: { id: archiveId },
    },
    async ({ id }) => {
      const { data, status } = await api.get(`/archives/${id}/tankoubons`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "extract_archive",
    {
      description: "Get a list of URLs pointing to all images/pages in an archive. Triggers background extraction if needed.",
      inputSchema: {
        id: archiveId,
        force: z.boolean().optional().describe("Force re-extraction"),
      },
    },
    async ({ id, force }) => {
      const { data, status } = await api.get(`/archives/${id}/files`, { force });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_archive_page",
    {
      description: "Get a specific page image from an archive. Returns the URL for the page.",
      inputSchema: {
        id: archiveId,
        path: z.string().describe("Image path (from extract_archive response)"),
      },
    },
    async ({ id, path }) => {
      const url = `${baseUrl()}/api/archives/${id}/page?path=${encodeURIComponent(path)}`;
      return text(`Page URL: ${url}`);
    }
  );

  server.registerTool(
    "download_archive",
    {
      description: "Get the download URL for an archive file.",
      inputSchema: { id: archiveId },
    },
    async ({ id }) => {
      const url = `${baseUrl()}/api/archives/${id}/download`;
      return text(`Download URL: ${url}`);
    }
  );

  server.registerTool(
    "update_archive_progress",
    {
      description: "[🔑] Update the reading progress for an archive (which page the user is on). Also updates the last-read timestamp. Only works if server-side progress tracking is enabled.",
      inputSchema: {
        id: archiveId,
        page: z.number().int().min(1).describe("Current page number (1-indexed)"),
      },
    },
    async ({ id, page }) => {
      requireKey();
      const { data, status } = await api.put(`/archives/${id}/progress/${page}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "clear_archive_new_flag",
    {
      description: "[🔑] Remove the 'New!' flag from a specific archive.",
      inputSchema: { id: archiveId },
    },
    async ({ id }) => {
      requireKey();
      const { data, status } = await api.del(`/archives/${id}/isnew`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "delete_archive",
    {
      description: "[🔑] Delete an archive (both metadata and file). ⚠️ This is irreversible! Ask for user confirmation before invoking.",
      inputSchema: { id: archiveId },
    },
    async ({ id }) => {
      requireKey();
      const { data, status } = await api.del(`/archives/${id}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "add_archive_toc",
    {
      description: "[🔑] Add an entry to the Table of Contents for an archive (maps a page number to a chapter/section title).",
      inputSchema: {
        id: archiveId,
        page: z.number().int().describe("Page number where the chapter/section starts"),
        title: z.string().describe("Title of the chapter/section"),
      },
    },
    async ({ id, page, title }) => {
      requireKey();
      const { data, status } = await api.put(`/archives/${id}/toc`, { query: { page, title } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "remove_archive_toc",
    {
      description: "[🔑] Remove an entry from the Table of Contents for an archive.",
      inputSchema: {
        id: archiveId,
        page: z.number().int().describe("Page number of the TOC entry to remove"),
      },
    },
    async ({ id, page }) => {
      requireKey();
      const { data, status } = await api.del(`/archives/${id}/toc`, { page });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  // ═══════════════════════════════════════════════════════
  //  DATABASE  (1 tool)
  // ═══════════════════════════════════════════════════════

  server.registerTool(
    "get_tag_stats",
    {
      description: "Get tag statistics from the database — all tags with their prevalence weight. Useful for understanding your library's content distribution.",
      inputSchema: {
        minweight: z.number().int().optional().describe("Minimum tag weight filter (default: 1 = all tags)"),
        hide_excluded_namespaces: z.boolean().optional().describe("Exclude namespaces configured in server settings"),
      },
    },
    async ({ minweight, hide_excluded_namespaces }) => {
      const { data, status } = await api.get("/database/stats", { minweight, hide_excluded_namespaces });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  // ═══════════════════════════════════════════════════════
  //  CATEGORY  (7 tools)
  // ═══════════════════════════════════════════════════════

  server.registerTool(
    "list_categories",
    {
      description: "List all categories (both static and dynamic).",
      inputSchema: {},
    },
    async () => {
      const { data, status } = await api.get("/categories");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_category",
    {
      description: "Get details of a specific category.",
      inputSchema: { id: categoryId },
    },
    async ({ id }) => {
      const { data, status } = await api.get(`/categories/${id}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "create_category",
    {
      description: "[🔑] Create a new category. Can be static (manually add archives) or dynamic (auto-match by search filter).",
      inputSchema: {
        name: z.string().describe("Category name"),
        search: z.string().optional().describe("Search predicate for dynamic categories"),
        pinned: z.boolean().optional().describe("Pin this category in the UI"),
      },
    },
    async ({ name, search, pinned }) => {
      requireKey();
      const { data, status } = await api.put("/categories", { form: { name, search, pinned: pinned ? "1" : undefined } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "update_category",
    {
      description: "[🔑] Update a category's name, search predicate, or pinned status.",
      inputSchema: {
        id: categoryId,
        name: z.string().optional().describe("New name"),
        search: z.string().optional().describe("New search predicate (can't add to a category that already has archives)"),
        pinned: z.boolean().optional().describe("Pin status (omitting unpins)"),
      },
    },
    async ({ id, name, search, pinned }) => {
      requireKey();
      const { data, status } = await api.put(`/categories/${id}`, { form: { name, search, pinned: pinned ? "1" : undefined } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "delete_category",
    {
      description: "[🔑] Delete a category. Does not delete the archives within it.",
      inputSchema: { id: categoryId },
    },
    async ({ id }) => {
      requireKey();
      const { data, status } = await api.del(`/categories/${id}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "add_archive_to_category",
    {
      description: "[🔑] Add an archive to a static category.",
      inputSchema: {
        id: categoryId,
        archive: z.string().describe("Archive ID to add"),
      },
    },
    async ({ id, archive }) => {
      requireKey();
      const { data, status } = await api.put(`/categories/${id}/${archive}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "remove_archive_from_category",
    {
      description: "[🔑] Remove an archive from a category.",
      inputSchema: {
        id: categoryId,
        archive: z.string().describe("Archive ID to remove"),
      },
    },
    async ({ id, archive }) => {
      requireKey();
      const { data, status } = await api.del(`/categories/${id}/${archive}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  // ═══════════════════════════════════════════════════════
  //  TANKOUBON  (10 tools)
  // ═══════════════════════════════════════════════════════

  server.registerTool(
    "list_tankoubons",
    {
      description: "List all Tankoubons (collections of multiple archives for continuous reading).",
      inputSchema: {
        page: z.number().int().optional().describe("Page number (depends on server archives_per_page setting)"),
      },
    },
    async ({ page }) => {
      const { data, status } = await api.get("/tankoubons", { page });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_tankoubon",
    {
      description: "Get details of a specific Tankoubon including archive list, metadata, and reading progress.",
      inputSchema: { id: tankId },
    },
    async ({ id }) => {
      const { data, status } = await api.get(`/tankoubons/${id}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "create_tankoubon",
    {
      description: "[🔑] Create a new Tankoubon or rename an existing one.",
      inputSchema: {
        name: z.string().describe("Name of the Tankoubon"),
        tankid: tankId.optional().describe("Existing Tankoubon ID to rename"),
      },
    },
    async ({ name, tankid }) => {
      requireKey();
      const { data, status } = await api.put("/tankoubons", { form: { name, tankid } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "update_tankoubon",
    {
      description: "[🔑] Update a Tankoubon's metadata (name, summary, tags) and/or its archive contents.",
      inputSchema: {
        id: tankId,
        archives: z.array(z.string()).optional().describe("Ordered array of archive IDs"),
        metadata_name: z.string().optional().describe("New name for the tank"),
        metadata_summary: z.string().optional().describe("New summary"),
        metadata_tags: z.string().optional().describe("Comma-separated tags (replaces existing unless append=true)"),
        metadata_append: z.boolean().optional().describe("Append tags instead of replacing"),
      },
    },
    async ({ id, archives, metadata_name, metadata_summary, metadata_tags, metadata_append }) => {
      requireKey();
      const body: Record<string, unknown> = {};
      if (archives) body.archives = archives;
      const hasMeta = metadata_name || metadata_summary || metadata_tags || metadata_append !== undefined;
      if (hasMeta) {
        const meta: Record<string, unknown> = {};
        if (metadata_name) meta.name = metadata_name;
        if (metadata_summary) meta.summary = metadata_summary;
        if (metadata_tags) meta.tags = metadata_tags;
        if (metadata_append !== undefined) meta.append = metadata_append;
        body.metadata = meta;
      }
      const { data, status } = await api.put(`/tankoubons/${id}`, { body });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "delete_tankoubon",
    {
      description: "[🔑] Delete a Tankoubon. Does NOT delete the underlying archives.",
      inputSchema: { id: tankId },
    },
    async ({ id }) => {
      requireKey();
      const { data, status } = await api.del(`/tankoubons/${id}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "add_archive_to_tankoubon",
    {
      description: "[🔑] Append an archive to the end of a Tankoubon.",
      inputSchema: { id: tankId, archive: archiveId },
    },
    async ({ id, archive }) => {
      requireKey();
      const { data, status } = await api.put(`/tankoubons/${id}/${archive}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "remove_archive_from_tankoubon",
    {
      description: "[🔑] Remove an archive from a Tankoubon.",
      inputSchema: { id: tankId, archive: archiveId },
    },
    async ({ id, archive }) => {
      requireKey();
      const { data, status } = await api.del(`/tankoubons/${id}/${archive}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_tankoubon_thumbnail",
    {
      description: "Get the cover thumbnail for a Tankoubon (sourced from the first page of the first archive by default). Returns URL.",
      inputSchema: {
        id: tankId,
        no_fallback: z.boolean().optional().describe("Queue thumbnail generation if it doesn't exist"),
      },
    },
    async ({ id, no_fallback }) => {
      const qs = no_fallback ? "?no_fallback=true" : "";
      const url = `${baseUrl()}/api/tankoubons/${id}/thumbnail${qs}`;
      return text(`Thumbnail URL: ${url}`);
    }
  );

  server.registerTool(
    "update_tankoubon_thumbnail",
    {
      description: "[🔑] Set the cover thumbnail using a global page number spanning all archives in the tank.",
      inputSchema: {
        id: tankId,
        page: z.number().int().min(1).describe("Global 1-indexed page number across all archives in the tank"),
      },
    },
    async ({ id, page }) => {
      requireKey();
      const { data, status } = await api.put(`/tankoubons/${id}/thumbnail`, { query: { page } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "update_tankoubon_progress",
    {
      description: "Update the reading progress for a Tankoubon using a global page number (spans all archives in the tank). Only works if server-side progress tracking is enabled.",
      inputSchema: {
        id: tankId,
        page: z.number().int().min(1).describe("Global 1-indexed page number"),
      },
    },
    async ({ id, page }) => {
      const { data, status } = await api.put(`/tankoubons/${id}/progress/${page}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  // ═══════════════════════════════════════════════════════
  //  SHINOBU  (4 tools)
  // ═══════════════════════════════════════════════════════

  server.registerTool(
    "get_shinobu_status",
    {
      description: "[🔑] Get the current status of the Shinobu FileWatcher (is it alive, PID).",
      inputSchema: {},
    },
    async () => {
      requireKey();
      const { data, status } = await api.get("/shinobu");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "stop_shinobu",
    {
      description: "[🔑] Stop the Shinobu FileWatcher. Use restart_shinobu to start it again.",
      inputSchema: {},
    },
    async () => {
      requireKey();
      const { data, status } = await api.post("/shinobu/stop");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "restart_shinobu",
    {
      description: "[🔑] Restart the Shinobu FileWatcher.",
      inputSchema: {},
    },
    async () => {
      requireKey();
      const { data, status } = await api.post("/shinobu/restart");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "rescan_shinobu",
    {
      description: "[🔑] Delete the internal file map and restart Shinobu, triggering a full filesystem rescan.",
      inputSchema: {},
    },
    async () => {
      requireKey();
      const { data, status } = await api.post("/shinobu/rescan");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  // ═══════════════════════════════════════════════════════
  //  MINION  (3 tools)
  // ═══════════════════════════════════════════════════════

  server.registerTool(
    "get_job_status",
    {
      description: "Check the status of a Minion background job (thumbnail generation, plugin execution, etc.).",
      inputSchema: {
        jobid: z.number().int().describe("Minion job ID"),
      },
    },
    async ({ jobid }) => {
      const { data, status } = await api.get(`/minion/${jobid}`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "get_job_detail",
    {
      description: "[🔑] Get detailed status for a Minion job (useful for plugin runs or URL downloads).",
      inputSchema: {
        jobid: z.number().int().describe("Minion job ID"),
      },
    },
    async ({ jobid }) => {
      requireKey();
      const { data, status } = await api.get(`/minion/${jobid}/detail`);
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "queue_job",
    {
      description: "[🔑] Queue a Minion job manually. Job types: thumbnail_task, tank_thumbnail_task, page_thumbnails, regen_all_thumbnails, find_duplicates, build_stat_hashes, handle_upload, download_url, run_plugin.",
      inputSchema: {
        jobname: z.enum(["thumbnail_task", "tank_thumbnail_task", "page_thumbnails", "regen_all_thumbnails", "find_duplicates", "build_stat_hashes", "handle_upload", "download_url", "run_plugin"]).describe("Job type"),
        args: z.string().describe("JSON array string of arguments for the job"),
        priority: z.number().int().optional().describe("Job priority (higher = more important, default: 0)"),
      },
    },
    async ({ jobname, args, priority }) => {
      requireKey();
      const { data, status } = await api.post(`/minion/${jobname}/queue`, { query: { args, priority } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  // ═══════════════════════════════════════════════════════
  //  MISC  (3 tools)
  // ═══════════════════════════════════════════════════════

  server.registerTool(
    "get_server_info",
    {
      description: "Get basic server information: version, mode flags (debug, no-fun, password), archive count, page tracking status, and more. Call this first to understand the server's capabilities.",
      inputSchema: {},
    },
    async () => {
      const { data, status } = await api.get("/info");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "download_url",
    {
      description: "[🔑] Download a file from a URL directly to the LANraragi server and add it to the library. The LRR server fetches the file itself — useful for large files that can't be base64-encoded over MCP.",
      inputSchema: {
        url: z.string().describe("URL of the file to download"),
        catid: z.string().optional().describe("Category ID to add the downloaded archive to"),
      },
    },
    async ({ url, catid }) => {
      requireKey();
      const { data, status } = await api.post("/download_url", { query: { url, catid } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "regen_thumbnails",
    {
      description: "[🔑] Queue a Minion job to regenerate thumbnails. By default only regenerates missing ones; use force=true for all.",
      inputSchema: {
        force: z.boolean().optional().describe("Regenerate ALL thumbnails, not just missing ones"),
      },
    },
    async ({ force }) => {
      requireKey();
      const { data, status } = await api.post("/regen_thumbs", { query: { force } });
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  server.registerTool(
    "clean_temp_folder",
    {
      description: "[🔑] Clean the server's temporary folder and report the new size.",
      inputSchema: {},
    },
    async () => {
      requireKey();
      const { data, status } = await api.del("/tempfolder");
      return text(`Status ${status}\n${fmt(data)}`);
    }
  );

  return server;
}
