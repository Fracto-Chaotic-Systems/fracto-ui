const TILES_FOLDER = "tiles";
const GENERATOR_FOLDER = "tiles/generator";
export const MESH_OPERATION_TEXT = Object.fromEntries(
  [
    "divisionPending",
    "divisionIdle",
    "divisionLevels",
    "targetQueue",
    "queueHint",
    "targetArea",
    "currentView",
    "capturedView",
    "allIndex",
    "first",
    "last",
    "priority",
    "topPriority",
    "endPriority",
    "addTarget",
    "targetConflict",
    "emptyQueue",
    "defaultQueue",
    "pauseQueue",
    "resumeQueue",
    "up",
    "down",
    "remove",
    "needView",
    "scanning",
    "queuePaused",
    "automationTitle",
    "autoStart",
    "autoHelp",
    "autoWaiting",
    "operatorHelp",
    "batch",
    "manual",
    "autoStop",
    "wholeHint",
    "autoNext",
    "noActive",
    "production",
    "browser",
    "recovery",
    "staged",
    "forbidden",
    "unsupported",
    "managerMode",
    "checking",
    "unavailable",
    "noJob",
    "levelLabel",
    "queuedCount",
    "leased",
    "clients",
    "remaining",
    "rate",
    "retried",
    "bytes",
    "uploaded",
    "averageMeshSize",
    "built",
    "failures",
    "buildTime",
    "uploadTime",
    "readyCount",
    "staleCount",
    "invalidCount",
    "recoverable",
    "recovered",
    "regenerate",
    "held",
    "rolled_back",
    "publishing",
    "startClient",
    "pauseClient",
    "stopClient",
    "pauseJob",
    "resumeJob",
    "cancelJob",
    "confirmCancel",
    "actionError",
    "runTotal",
    "runFinished",
    "countingRun",
    "tilesAcrossLevels",
    "tileAtLevel",
    "tilesAtLevel",
    "idle",
    "claiming",
    "waiting",
    "draining",
    "paused",
    "stopped",
    "expired",
    "incompatible",
    "building",
    "uploading",
    "loadingSource",
    "savedTile",
    "busy",
    "retry",
    "activeJob",
    "scopeNote",
    "jobSaved",
    "jobFailed",
    "details",
    "detailsLink",
    "infoLink",

    "title",
    "start",
    "stop",
    "resume",
    "close",
    "ready",
    "queued",
    "running",
    "stopping",
    "completed",
    "partial",
    "failed",
    "cancelled",
    "error",
    "changed",
    "lost",
    "operator",
    "saved",
    "failed_count",
    "last_tile",
    "preview_tile",
    "preview_mesh",
    "preview_height",
    "preview_waiting",
    "preview_loading",
    "preview_failed",
    "preview_webgl",
  ].map((name) => [name, `${TILES_FOLDER}/mesh_operation/${name}`]),
);
export const MESH_MAP_TEXT = Object.fromEntries(
  [
    "client_mode",
    "heat_map",
    "title",
    "loading",
    "waiting",
    "empty",
    "error",
    "retry",
    "all",
    "level",
    "meshes",
    "coverage",
    "shade",
    "tile_count",
    "mesh_count",
    "can_do",
  ].map((name) => [name, `${TILES_FOLDER}/mesh_map/${name}`]),
);
export const KEY_TILES_TRANSFORM = `${TILES_FOLDER}/transform`;
export const KEY_TILES_MESH_TRANSFORMS = `${TILES_FOLDER}/mesh_transforms`;

export const KEY_TILES_OVERVIEW = `${TILES_FOLDER}/tiles_overview`;
export const KEY_TILES_SETTINGS = `${TILES_FOLDER}/tiles_settings`;
export const KEY_TILES_STATUS = `${TILES_FOLDER}/tiles_status`;
export const KEY_TILES_STATUS_EFFECTIVENESS = `${TILES_FOLDER}/tiles_status_effectiveness`;
export const KEY_TILES_LOGS = `${TILES_FOLDER}/tiles_logs`;
export const KEY_TILES_SIDEBAR_LOGS = `${TILES_FOLDER}/sidebar_logs`;
export const KEY_TILES_GENERATOR = `${TILES_FOLDER}/tiles_generator`;
export const KEY_TILES_INSPECTOR = `${TILES_FOLDER}/tiles_inspector`;
export const KEY_TILES_TEST = `${TILES_FOLDER}/tiles_test`;
export const KEY_TILES_TEST_HARNESS = `${TILES_FOLDER}/test_harness`;
export const KEY_TILES_TEST_BENCHMARKS = `${TILES_FOLDER}/test_benchmarks`;
export const KEY_TILES_TEST_ANIMATION = `${TILES_FOLDER}/test_animation`;
export const KEY_TILES_TEST_REFACTOR = `${TILES_FOLDER}/test_refactor`;
export const KEY_TILES_TEST_ANIMATION_FRAME_RATE = `${TILES_FOLDER}/test_animation_frame_rate`;
export const KEY_TILES_TEST_ANIMATION_IMAGE_SIZE = `${TILES_FOLDER}/test_animation_image_size`;
export const KEY_TILES_TEST_ANIMATION_FRAME_COUNTER = `${TILES_FOLDER}/test_animation_frame_counter`;
export const KEY_TILES_TEST_ANIMATION_FRAME_INDEX = `${TILES_FOLDER}/test_animation_frame_index`;
export const KEY_TILES_TEST_ANIMATION_LOAD = `${TILES_FOLDER}/test_animation_load`;
export const KEY_TILES_TEST_ANIMATION_LOADING = `${TILES_FOLDER}/test_animation_loading`;
export const KEY_TILES_TEST_ANIMATION_CUSTOM = `${TILES_FOLDER}/test_animation_custom`;
export const KEY_TILES_TEST_STEP_INDEX = `${TILES_FOLDER}/test_step_index`;
export const KEY_TILES_TEST_DURATION_MS = `${TILES_FOLDER}/test_duration_ms`;
export const KEY_TILES_TEST_COMBINE_RESULTS = `${TILES_FOLDER}/test_combine_results`;
export const KEY_TILES_TEST_COMBINATION_SIMPLE = `${TILES_FOLDER}/test_combination_simple`;
export const KEY_TILES_TEST_COMBINATION_SIMPLE_HELP = `${TILES_FOLDER}/test_combination_simple_help`;
export const KEY_TILES_TEST_COMBINATION_INTERPOLATED = `${TILES_FOLDER}/test_combination_interpolated`;
export const KEY_TILES_TEST_COMBINATION_INTERPOLATED_HELP = `${TILES_FOLDER}/test_combination_interpolated_help`;
export const KEY_TILES_TEST_LEGACY_MIN = `${TILES_FOLDER}/test_legacy_min`;
export const KEY_TILES_TEST_LEGACY_MEDIAN = `${TILES_FOLDER}/test_legacy_median`;
export const KEY_TILES_TEST_LEGACY_MAX = `${TILES_FOLDER}/test_legacy_max`;
export const KEY_TILES_TEST_TURBO_MIN = `${TILES_FOLDER}/test_turbo_min`;
export const KEY_TILES_TEST_TURBO_MEDIAN = `${TILES_FOLDER}/test_turbo_median`;
export const KEY_TILES_TEST_TURBO_MAX = `${TILES_FOLDER}/test_turbo_max`;
export const KEY_TILES_GENERATE = `${TILES_FOLDER}/tiles_generate`;
export const KEY_TILES_GENERATOR_INDEX = `${GENERATOR_FOLDER}/tile_index`;
export const KEY_TILES_GENERATOR_DURATION = `${GENERATOR_FOLDER}/tile_duration`;
export const KEY_TILES_GENERATOR_DONE_AT = `${GENERATOR_FOLDER}/tile_done_at`;
export const KEY_TILES_GENERATOR_IS_BLANK = `${GENERATOR_FOLDER}/tile_is_blank`;
export const KEY_TILES_GENERATOR_IS_INTERIOR = `${GENERATOR_FOLDER}/tile_is_interior`;
export const KEY_TILES_GENERATOR_SHORT_CODE = `${GENERATOR_FOLDER}/tile_short_code`;
export const KEY_TILES_GENERATOR_AUTOMATION_ADD = `${GENERATOR_FOLDER}/automation_add`;
export const KEY_TILES_GENERATOR_AUTOMATION_RUN = `${GENERATOR_FOLDER}/automation_run`;
export const KEY_TILES_GENERATOR_AUTOMATION_OPERATION = `${GENERATOR_FOLDER}/automation_operation`;
export const KEY_TILES_GENERATOR_AUTOMATION_LEVEL = `${GENERATOR_FOLDER}/automation_level`;
export const KEY_TILES_GENERATOR_AUTOMATION_SHORTCODES = `${GENERATOR_FOLDER}/automation_shortcodes`;
export const KEY_TILES_GENERATOR_AUTOMATION_SAVE = `${GENERATOR_FOLDER}/automation_save`;
export const KEY_TILES_GENERATOR_AUTOMATION_JOB_TITLE = `${GENERATOR_FOLDER}/automation_job_title`;
export const KEY_TILES_GENERATOR_AUTOMATION_JOB_TASKS = `${GENERATOR_FOLDER}/automation_job_tasks`;
export const KEY_TILES_GENERATOR_AUTOMATION_JOB_CREATED = `${GENERATOR_FOLDER}/automation_job_created`;
export const KEY_TILES_GENERATOR_AUTOMATION_GO = `${GENERATOR_FOLDER}/automation_go`;
export const KEY_TILES_GENERATOR_AUTOMATION_STOP = `${GENERATOR_FOLDER}/automation_stop`;
export const KEY_TILES_GENERATOR_AUTOMATION_STOP_AFTER_JOB = `${GENERATOR_FOLDER}/automation_stop_after_job`;
export const KEY_TILES_GENERATOR_AUTOMATION_STATE = `${GENERATOR_FOLDER}/automation_state`;
export const KEY_TILES_GENERATOR_AUTOMATION_PROGRESS = `${GENERATOR_FOLDER}/automation_progress`;
export const KEY_TILES_GENERATOR_AUTOMATION_TASK = `${GENERATOR_FOLDER}/automation_task`;
export const KEY_TILES_GENERATOR_AUTOMATION_ATTEMPT = `${GENERATOR_FOLDER}/automation_attempt`;
export const KEY_TILES_GENERATOR_AUTOMATION_ERROR = `${GENERATOR_FOLDER}/automation_error`;
export const KEY_TILES_GENERATOR_AUTOMATION_COUNTDOWN = `${GENERATOR_FOLDER}/automation_countdown`;

export const APP_TILES_TEXT = {
  [MESH_OPERATION_TEXT.divisionPending]:
    "Level assignment pending. Production paused.",
  [MESH_OPERATION_TEXT.divisionIdle]: "No levels assigned",
  [MESH_OPERATION_TEXT.divisionLevels]: "Assigned levels",
  [MESH_OPERATION_TEXT.targetQueue]: "Production priorities",
  [MESH_OPERATION_TEXT.queueHint]:
    "Select a Can Do count to capture its view and level, or set a range here. The queue runs from top to bottom. Changes apply to future batches.",
  [MESH_OPERATION_TEXT.targetArea]: "Region",
  [MESH_OPERATION_TEXT.currentView]: "Current view",
  [MESH_OPERATION_TEXT.capturedView]: "Captured view",
  [MESH_OPERATION_TEXT.allIndex]: "Entire index",
  [MESH_OPERATION_TEXT.first]: "From level",
  [MESH_OPERATION_TEXT.last]: "To level",
  [MESH_OPERATION_TEXT.priority]: "Priority",
  [MESH_OPERATION_TEXT.topPriority]: "Add first",
  [MESH_OPERATION_TEXT.endPriority]: "Add last",
  [MESH_OPERATION_TEXT.addTarget]: "Queue target",
  [MESH_OPERATION_TEXT.targetConflict]:
    "Queue changed, full or duplicate. Check the list before retrying.",
  [MESH_OPERATION_TEXT.emptyQueue]:
    "No targets. Add one in Manager to discover missing meshes.",
  [MESH_OPERATION_TEXT.defaultQueue]:
    "The first custom target replaces the default whole-index search.",
  [MESH_OPERATION_TEXT.pauseQueue]: "Pause discovery",
  [MESH_OPERATION_TEXT.resumeQueue]: "Resume discovery",
  [MESH_OPERATION_TEXT.up]: "Move up",
  [MESH_OPERATION_TEXT.down]: "Move down",
  [MESH_OPERATION_TEXT.remove]: "Remove",
  [MESH_OPERATION_TEXT.needView]: "Waiting for navigator",
  [MESH_OPERATION_TEXT.scanning]: "Scanning level",
  [MESH_OPERATION_TEXT.queuePaused]:
    "Discovery paused. Submitted work can still run.",
  [MESH_OPERATION_TEXT.automationTitle]: "Automatic mesh discovery",
  [MESH_OPERATION_TEXT.autoStart]: "Start automation",
  [MESH_OPERATION_TEXT.autoHelp]:
    "Finish submitted work, then request missing meshes in priority order. The server can finish the current batch after you stop.",
  [MESH_OPERATION_TEXT.autoWaiting]:
    "No eligible meshes found. Checking again shortly.",
  [MESH_OPERATION_TEXT.operatorHelp]:
    "Choose a Can Do count on the heat map tab to submit a manual transform.",
  [MESH_OPERATION_TEXT.batch]: "batch:",
  [MESH_OPERATION_TEXT.manual]: "Manual job",
  [MESH_OPERATION_TEXT.autoStop]: "Stop automation",
  [MESH_OPERATION_TEXT.wholeHint]:
    "With no custom priorities, starting automation searches all permitted indexed levels.",
  [MESH_OPERATION_TEXT.autoNext]: "First priority",
  [MESH_OPERATION_TEXT.noActive]: "No active job",
  [MESH_OPERATION_TEXT.production]: "Mesh production",
  [MESH_OPERATION_TEXT.browser]: "This browser",
  [MESH_OPERATION_TEXT.recovery]: "Legacy recovery",
  [MESH_OPERATION_TEXT.staged]:
    "Browser generation is disabled on this server.",
  [MESH_OPERATION_TEXT.forbidden]:
    "An authorized generator account is required.",
  [MESH_OPERATION_TEXT.unsupported]:
    "Use a secure browser with Web Workers and gzip support.",
  [MESH_OPERATION_TEXT.managerMode]:
    "Switch to operator or automation mode to generate meshes.",
  [MESH_OPERATION_TEXT.checking]: "Checking production status…",
  [MESH_OPERATION_TEXT.unavailable]: "Production status unavailable. Retrying…",
  [MESH_OPERATION_TEXT.noJob]:
    "No active region job. Select a can-do count below to prepare one.",
  [MESH_OPERATION_TEXT.levelLabel]: "Level",
  [MESH_OPERATION_TEXT.queuedCount]: "Queued",
  [MESH_OPERATION_TEXT.leased]: "Leased",
  [MESH_OPERATION_TEXT.clients]: "Working browsers",
  [MESH_OPERATION_TEXT.remaining]: "Remaining",
  [MESH_OPERATION_TEXT.rate]: "Meshes/min",
  [MESH_OPERATION_TEXT.retried]: "Retries",
  [MESH_OPERATION_TEXT.bytes]: "Data saved",
  [MESH_OPERATION_TEXT.uploaded]: "Uploaded",
  [MESH_OPERATION_TEXT.averageMeshSize]: "Average mesh size",
  [MESH_OPERATION_TEXT.built]: "Generated",
  [MESH_OPERATION_TEXT.failures]: "Failures",
  [MESH_OPERATION_TEXT.buildTime]: "Build",
  [MESH_OPERATION_TEXT.uploadTime]: "Upload",
  [MESH_OPERATION_TEXT.readyCount]: "Ready",
  [MESH_OPERATION_TEXT.staleCount]: "Stale",
  [MESH_OPERATION_TEXT.invalidCount]: "Invalid",
  [MESH_OPERATION_TEXT.recoverable]: "Verified",
  [MESH_OPERATION_TEXT.recovered]: "Recovered",
  [MESH_OPERATION_TEXT.regenerate]: "Rebuild",
  [MESH_OPERATION_TEXT.held]: "Held",
  [MESH_OPERATION_TEXT.rolled_back]: "Restored",
  [MESH_OPERATION_TEXT.publishing]: "Publishing",
  [MESH_OPERATION_TEXT.startClient]: "Start generator",
  [MESH_OPERATION_TEXT.pauseClient]: "Pause after tile",
  [MESH_OPERATION_TEXT.stopClient]: "Stop generator",
  [MESH_OPERATION_TEXT.pauseJob]: "Pause job",
  [MESH_OPERATION_TEXT.resumeJob]: "Resume job",
  [MESH_OPERATION_TEXT.cancelJob]: "Cancel job",
  [MESH_OPERATION_TEXT.confirmCancel]:
    "Cancel this region job for all workers? Saved meshes will remain available.",
  [MESH_OPERATION_TEXT.actionError]:
    "Could not update the job. Check its current status.",
  [MESH_OPERATION_TEXT.runTotal]: "This run ·",
  [MESH_OPERATION_TEXT.runFinished]: "Run finished ·",
  [MESH_OPERATION_TEXT.countingRun]: "Counting eligible meshes…",
  [MESH_OPERATION_TEXT.tilesAcrossLevels]: "tiles across levels",
  [MESH_OPERATION_TEXT.tileAtLevel]: "tile at level",
  [MESH_OPERATION_TEXT.tilesAtLevel]: "tiles at level",
  [MESH_OPERATION_TEXT.idle]: "Idle",
  [MESH_OPERATION_TEXT.claiming]: "Requesting work",
  [MESH_OPERATION_TEXT.waiting]: "Waiting for a tile",
  [MESH_OPERATION_TEXT.draining]: "Finishing current tile",
  [MESH_OPERATION_TEXT.paused]: "Paused",
  [MESH_OPERATION_TEXT.stopped]: "Stopped",
  [MESH_OPERATION_TEXT.expired]: "Lease lost. Restart to request another tile.",
  [MESH_OPERATION_TEXT.incompatible]:
    "Mesh profile changed. Reload before restarting.",
  [MESH_OPERATION_TEXT.building]: "Building mesh",
  [MESH_OPERATION_TEXT.uploading]: "Uploading mesh",
  [MESH_OPERATION_TEXT.loadingSource]: "Loading source",
  [MESH_OPERATION_TEXT.savedTile]: "Mesh stored",
  [MESH_OPERATION_TEXT.busy]: "Another generator is using this account",
  [MESH_OPERATION_TEXT.retry]: "Could not finish this request. Retrying…",
  [MESH_OPERATION_TEXT.activeJob]: "Running",
  [MESH_OPERATION_TEXT.scopeNote]:
    "Pause job stops new assignments. Current tiles can finish.",
  [MESH_OPERATION_TEXT.jobSaved]: "Saved",
  [MESH_OPERATION_TEXT.jobFailed]: "Failed",
  [MESH_OPERATION_TEXT.details]: "Production details",
  [MESH_OPERATION_TEXT.detailsLink]: "details",
  [MESH_OPERATION_TEXT.infoLink]: "info",
  [MESH_OPERATION_TEXT.title]: "transforming {count} tiles of level {level}",
  [MESH_OPERATION_TEXT.start]: "start",
  [MESH_OPERATION_TEXT.stop]: "stop",
  [MESH_OPERATION_TEXT.resume]: "resume",
  [MESH_OPERATION_TEXT.close]: "close",
  [MESH_OPERATION_TEXT.ready]: "ready to transform",
  [MESH_OPERATION_TEXT.queued]: "waiting for the mesh worker",
  [MESH_OPERATION_TEXT.running]: "transforming tiles",
  [MESH_OPERATION_TEXT.stopping]: "stopping and saving completed meshes",
  [MESH_OPERATION_TEXT.completed]: "transformation complete",
  [MESH_OPERATION_TEXT.partial]: "some tiles could not be transformed",
  [MESH_OPERATION_TEXT.failed]:
    "transformation failed; completed meshes remain saved",
  [MESH_OPERATION_TEXT.cancelled]: "stopped; completed meshes remain saved",
  [MESH_OPERATION_TEXT.error]: "unable to update the transform operation",
  [MESH_OPERATION_TEXT.changed]:
    "tile availability changed; refresh and select the count again",
  [MESH_OPERATION_TEXT.lost]:
    "the worker restarted; refresh and select the remaining tiles",
  [MESH_OPERATION_TEXT.operator]:
    "switch to operator mode to start a transformation",
  [MESH_OPERATION_TEXT.saved]: "meshes saved",
  [MESH_OPERATION_TEXT.failed_count]: "failed",
  [MESH_OPERATION_TEXT.last_tile]: "last tile",
  [MESH_OPERATION_TEXT.preview_tile]: "source tile",
  [MESH_OPERATION_TEXT.preview_mesh]: "meshed tile",
  [MESH_OPERATION_TEXT.preview_height]: "relief height",
  [MESH_OPERATION_TEXT.preview_waiting]: "waiting for the first meshed tile",
  [MESH_OPERATION_TEXT.preview_loading]: "loading tile preview",
  [MESH_OPERATION_TEXT.preview_failed]:
    "tile preview unavailable; transformation continues",
  [MESH_OPERATION_TEXT.preview_webgl]: "3D preview requires WebGL",
  [MESH_MAP_TEXT.shade]: "shade",
  [MESH_MAP_TEXT.tile_count]: "tile count",
  [MESH_MAP_TEXT.mesh_count]: "mesh count",
  [MESH_MAP_TEXT.can_do]: "can do",
  [MESH_MAP_TEXT.client_mode]: "client mode",
  [MESH_MAP_TEXT.heat_map]: "heat map",
  [MESH_MAP_TEXT.title]: "mesh heat map",
  [MESH_MAP_TEXT.loading]: "loading mesh heat map",
  [MESH_MAP_TEXT.waiting]: "waiting for navigator",
  [MESH_MAP_TEXT.empty]: "no mesh files cover this view",
  [MESH_MAP_TEXT.error]: "unable to refresh the mesh heat map",
  [MESH_MAP_TEXT.retry]: "retry",
  [MESH_MAP_TEXT.all]: "all levels",
  [MESH_MAP_TEXT.level]: "level",
  [MESH_MAP_TEXT.meshes]: "meshes",
  [MESH_MAP_TEXT.coverage]: "coverage",
  [KEY_TILES_TRANSFORM]: "transform",
  [KEY_TILES_MESH_TRANSFORMS]: "mesh transforms",
  [KEY_TILES_OVERVIEW]: "tiles overview",
  [KEY_TILES_SETTINGS]: "tiles settings",
  [KEY_TILES_STATUS]: "tiles status",
  [KEY_TILES_STATUS_EFFECTIVENESS]: "cache effectiveness",
  [KEY_TILES_LOGS]: "tiles logs",
  [KEY_TILES_SIDEBAR_LOGS]: "logs",
  [KEY_TILES_GENERATOR]: "generate",
  [KEY_TILES_INSPECTOR]: "inspect",
  [KEY_TILES_TEST]: "test",
  [KEY_TILES_TEST_HARNESS]: "test harness",
  [KEY_TILES_TEST_BENCHMARKS]: "benchmarks",
  [KEY_TILES_TEST_ANIMATION]: "animation",
  [KEY_TILES_TEST_REFACTOR]: "refactor",
  [KEY_TILES_TEST_ANIMATION_FRAME_RATE]: "frame rate",
  [KEY_TILES_TEST_ANIMATION_IMAGE_SIZE]: "image size",
  [KEY_TILES_TEST_ANIMATION_FRAME_COUNTER]: "frame count",
  [KEY_TILES_TEST_ANIMATION_FRAME_INDEX]: "frame index",
  [KEY_TILES_TEST_ANIMATION_LOAD]: "load test",
  [KEY_TILES_TEST_ANIMATION_LOADING]: "loading...",
  [KEY_TILES_TEST_ANIMATION_CUSTOM]: "custom",
  [KEY_TILES_TEST_STEP_INDEX]: "step index",
  [KEY_TILES_TEST_DURATION_MS]: "duration (ms)",
  [KEY_TILES_TEST_COMBINE_RESULTS]: "combine results",
  [KEY_TILES_TEST_COMBINATION_SIMPLE]: "simple",
  [KEY_TILES_TEST_COMBINATION_SIMPLE_HELP]: "averaged",
  [KEY_TILES_TEST_COMBINATION_INTERPOLATED]: "interpolated",
  [KEY_TILES_TEST_COMBINATION_INTERPOLATED_HELP]: "robust fit",
  [KEY_TILES_TEST_LEGACY_MIN]: "legacy min",
  [KEY_TILES_TEST_LEGACY_MEDIAN]: "legacy med",
  [KEY_TILES_TEST_LEGACY_MAX]: "legacy max",
  [KEY_TILES_TEST_TURBO_MIN]: "turbo min",
  [KEY_TILES_TEST_TURBO_MEDIAN]: "turbo med",
  [KEY_TILES_TEST_TURBO_MAX]: "turbo max",
  [KEY_TILES_GENERATE]: "generate tiles",
  [KEY_TILES_GENERATOR_INDEX]: "index",
  [KEY_TILES_GENERATOR_DURATION]: "dur (s)",
  [KEY_TILES_GENERATOR_DONE_AT]: "completed",
  [KEY_TILES_GENERATOR_IS_BLANK]: "blank",
  [KEY_TILES_GENERATOR_IS_INTERIOR]: "inter",
  [KEY_TILES_GENERATOR_SHORT_CODE]: "short code",
  [KEY_TILES_GENERATOR_AUTOMATION_ADD]: "click to add",
  [KEY_TILES_GENERATOR_AUTOMATION_RUN]: "run jobs now",
  [KEY_TILES_GENERATOR_AUTOMATION_OPERATION]: "type",
  [KEY_TILES_GENERATOR_AUTOMATION_LEVEL]: "level",
  [KEY_TILES_GENERATOR_AUTOMATION_SHORTCODES]: "count",
  [KEY_TILES_GENERATOR_AUTOMATION_SAVE]: "save job",
  [KEY_TILES_GENERATOR_AUTOMATION_JOB_TITLE]: "title",
  [KEY_TILES_GENERATOR_AUTOMATION_JOB_TASKS]: "tasks",
  [KEY_TILES_GENERATOR_AUTOMATION_JOB_CREATED]: "created",
  [KEY_TILES_GENERATOR_AUTOMATION_GO]: "go",
  [KEY_TILES_GENERATOR_AUTOMATION_STOP]: "stop",
  [KEY_TILES_GENERATOR_AUTOMATION_STOP_AFTER_JOB]: "stop after the current job",
  [KEY_TILES_GENERATOR_AUTOMATION_STATE]: "state",
  [KEY_TILES_GENERATOR_AUTOMATION_PROGRESS]: "progress",
  [KEY_TILES_GENERATOR_AUTOMATION_TASK]: "task",
  [KEY_TILES_GENERATOR_AUTOMATION_ATTEMPT]: "attempt",
  [KEY_TILES_GENERATOR_AUTOMATION_ERROR]: "error",
  [KEY_TILES_GENERATOR_AUTOMATION_COUNTDOWN]: "generating tiles in",
};
