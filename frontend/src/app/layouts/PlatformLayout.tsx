import { featureNav } from '../features';

import { AppShell } from './components/AppShell';

const platformNav = featureNav('platform');

export function PlatformLayout() {
  return (
    <AppShell
      navItems={platformNav}
      navLabel="Platform"
      areaLabel="Platform admin"
      topbarStart={<span className="text-sm font-medium text-carbon-700">Platform console</span>}
    />
  );
}
