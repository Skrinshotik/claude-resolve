import React from 'react';
import SidebarAssets from './SidebarAssets';
import SidebarSettings from './SidebarSettings';

export default function Sidebar({ config, capabilities, onConfigChange }) {
    return (
        <aside className="sb">
            <SidebarAssets />
            <SidebarSettings
                config={config}
                capabilities={capabilities}
                onConfigChange={onConfigChange}
            />
        </aside>
    );
}
