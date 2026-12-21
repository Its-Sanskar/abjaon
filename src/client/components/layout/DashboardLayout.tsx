import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

export const DashboardLayout: React.FC = () => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  return (
    <div className="h-screen supports-[height:100dvh]:h-[100dvh] w-full overflow-hidden bg-slate-50 flex flex-col print:h-auto print:overflow-visible print:bg-white">
      <div className="print:hidden">
        <Navbar onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)} />
      </div>
      <div className="flex-1 min-h-0 flex w-full overflow-hidden relative print:overflow-visible">
        {/* Desktop Sidebar anchored flush to the left edge */}
        <div className="print:hidden h-full flex">
          <Sidebar />
        </div>

        {/* Mobile Drawer Sidebar */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="relative z-10 h-full">
              <Sidebar mobile onNavigate={() => setMobileNavOpen(false)} />
            </div>
          </div>
        )}

        {/* Fluid Main Canvas with scrollbar at viewport right edge */}
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
