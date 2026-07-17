const WorkflowIntegration = process.platform === 'darwin'
    ? require('../WorkflowIntegration.darwin.node')
    : require('../WorkflowIntegration.node');

const PLUGIN_ID = 'com.clauderesolve.plugin';
const { buildTimelineContext, readFirstEnabledSubtitleTrack } = require('./timeline-context');

let resolveObj = null;
let projectManagerObj = null;

async function initResolveInterface() {
    const isSuccess = await WorkflowIntegration.Initialize(PLUGIN_ID);
    if (!isSuccess) {
        console.error('Failed to initialize Resolve interface');
        return null;
    }

    const resolve = await WorkflowIntegration.GetResolve();
    if (!resolve) {
        console.error('Failed to get Resolve object');
        return null;
    }

    return resolve;
}

async function cleanupResolveInterface() {
    const isSuccess = WorkflowIntegration.CleanUp();
    if (!isSuccess) {
        console.error('Failed to cleanup Resolve interface');
    }
    resolveObj = null;
    projectManagerObj = null;
    return isSuccess;
}

async function getResolve() {
    if (!resolveObj) {
        resolveObj = await initResolveInterface();
    }
    return resolveObj;
}

async function getProjectManager() {
    if (!projectManagerObj) {
        const resolve = await getResolve();
        if (resolve) {
            projectManagerObj = await resolve.GetProjectManager();
        }
    }
    return projectManagerObj;
}

async function getCurrentProject() {
    const pm = await getProjectManager();
    if (!pm) return null;
    return await pm.GetCurrentProject();
}

async function handleOpenPage(_event, pageName) {
    const resolve = await getResolve();
    if (!resolve) return false;
    if (await resolve.GetCurrentPage() === pageName) return true;
    return await resolve.OpenPage(pageName);
}

async function handleGetCurrentPage() {
    const resolve = await getResolve();
    if (!resolve) return null;
    return await resolve.GetCurrentPage();
}

async function handleGetProjectName() {
    const project = await getCurrentProject();
    if (!project) return null;
    return await project.GetName();
}

async function handleGetCurrentTimeline() {
    const project = await getCurrentProject();
    if (!project) return null;
    const timeline = await project.GetCurrentTimeline();
    if (!timeline) return null;
    return await timeline.GetName();
}

async function callOptional(target, method, fallback = null) {
    if (!target || typeof target[method] !== 'function') return fallback;
    try {
        const value = await target[method]();
        return value == null ? fallback : value;
    } catch (_error) {
        return fallback;
    }
}

async function handleGetTimelineContext() {
    const project = await getCurrentProject();
    if (!project) throw new Error('No Resolve project is open.');
    const timeline = await project.GetCurrentTimeline();
    if (!timeline) throw new Error('No Resolve timeline is open.');

    const [
        projectId, projectName, timelineId, timelineName,
        timelineStart, timelineEnd, fpsValue, marks, subtitleTrackCount
    ] = await Promise.all([
        callOptional(project, 'GetUniqueId', ''),
        callOptional(project, 'GetName', ''),
        callOptional(timeline, 'GetUniqueId', ''),
        callOptional(timeline, 'GetName', ''),
        timeline.GetStartFrame(),
        timeline.GetEndFrame(),
        timeline.GetSetting('timelineFrameRate'),
        timeline.GetMarkInOut(),
        timeline.GetTrackCount('subtitle')
    ]);

    const { subtitleTrack, subtitleItems } = await readFirstEnabledSubtitleTrack(timeline, subtitleTrackCount);

    return buildTimelineContext({
        projectId,
        projectName,
        timelineId,
        timelineName,
        timelineStart,
        timelineEnd,
        fps: parseFloat(fpsValue),
        marks,
        subtitleTrack,
        subtitleItems
    });
}

async function handleValidateTimelineContext(_event, context) {
    if (!context?.projectId || !context?.timelineId) {
        return { valid: false, error: 'Timeline context is missing its project or timeline identity.' };
    }
    const project = await getCurrentProject();
    if (!project) return { valid: false, error: 'No Resolve project is open.' };
    const timeline = await project.GetCurrentTimeline();
    if (!timeline) return { valid: false, error: 'No Resolve timeline is open.' };
    const [projectId, timelineId] = await Promise.all([
        callOptional(project, 'GetUniqueId', ''),
        callOptional(timeline, 'GetUniqueId', '')
    ]);
    const valid = String(projectId) === String(context.projectId) &&
        String(timelineId) === String(context.timelineId);
    return valid
        ? { valid: true }
        : { valid: false, error: 'Switch back to the project and timeline where this In/Out context was captured.' };
}

function setupResolveHandlers(ipcMain) {
    ipcMain.handle('resolve:openPage', handleOpenPage);
    ipcMain.handle('resolve:getCurrentPage', handleGetCurrentPage);
    ipcMain.handle('resolve:getProjectName', handleGetProjectName);
    ipcMain.handle('resolve:getCurrentTimeline', handleGetCurrentTimeline);
    ipcMain.handle('resolve:getTimelineContext', handleGetTimelineContext);
    ipcMain.handle('resolve:validateTimelineContext', handleValidateTimelineContext);
    ipcMain.handle('resolve:cleanup', cleanupResolveInterface);
}

module.exports = {
    setupResolveHandlers,
    handleGetProjectName,
    handleGetCurrentPage,
    handleGetCurrentTimeline,
    handleGetTimelineContext,
    handleValidateTimelineContext,
    getResolve,
    getCurrentProject
};
