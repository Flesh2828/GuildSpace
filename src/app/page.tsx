'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Navbar } from '@/components/Navbar';
import { Sidebar } from '@/components/Sidebar';
import { DashboardView } from '@/components/views/DashboardView';
import { RoomsCatalogView } from '@/components/views/RoomsCatalogView';
import { AvailabilityCalendarView } from '@/components/views/AvailabilityCalendarView';
import { ReservationFormView } from '@/components/views/ReservationFormView';
import { ApprovalsView } from '@/components/views/ApprovalsView';
import { MyReservationsView } from '@/components/views/MyReservationsView';
import { RoomManagementView } from '@/components/views/RoomManagementView';
import { ReportsView } from '@/components/views/ReportsView';
import { DocsView } from '@/components/views/DocsView';
import { LoginView } from '@/components/views/LoginView';
import { IdentityVerificationView } from '@/components/views/IdentityVerificationView';
import { IdentityApprovalsView } from '@/components/views/IdentityApprovalsView';
import { GuildHubView } from '@/components/views/GuildHubView';
import { AcademicSyncView } from '@/components/views/AcademicSyncView';
import { IntegrationsView } from '@/components/views/IntegrationsView';
import {
  LayoutDashboard,
  Building,
  CalendarDays,
  Plus,
  Clock3,
  CheckSquare2,
  Loader2,
} from 'lucide-react';
import {
  isAdminRole,
  isPengelolaRole,
  isUserIdentityVerified,
} from '@/lib/authHelpers';

export default function Home() {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    isAuthenticated,
    isAuthLoading,
    reservations,
  } = useApp();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen roombook-mesh-bg flex items-center justify-center p-6 font-sans">
        <div className="glass-dock rounded-[28px] px-8 py-7 text-center space-y-3">
          <Loader2 className="w-8 h-8 mx-auto text-brand-teal animate-spin" />
          <p className="text-xs font-bold text-slate-700">
            Memuat sesi Supabase Auth &amp; profil Anda...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginView />;
  }

  if (!isUserIdentityVerified(currentUser)) {
    return <IdentityVerificationView />;
  }

  const isPengelola = isPengelolaRole(currentUser.role);
  const isAdmin = isAdminRole(currentUser.role);
  const pendingCount = reservations.filter((r) =>
    isAdmin ? r.status === 'PENDING' : r.userId === currentUser.id && r.status === 'PENDING'
  ).length;

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView />;
      case 'guild_hub':
        return <GuildHubView />;
      case 'catalog':
        return <RoomsCatalogView />;
      case 'availability':
        return <AvailabilityCalendarView />;
      case 'new_booking':
        return <ReservationFormView />;
      case 'my_bookings':
        return <MyReservationsView />;
      case 'integrations':
        return <IntegrationsView />;
      case 'approvals':
        return isAdmin ? <ApprovalsView /> : <DashboardView />;
      case 'identity_verifications':
        return isAdmin ? <IdentityApprovalsView /> : <DashboardView />;
      case 'academic_sync':
        return isPengelola ? <AcademicSyncView /> : <DashboardView />;
      case 'room_management':
        return isAdmin ? <RoomManagementView /> : <DashboardView />;
      case 'reports':
        return isAdmin ? <ReportsView /> : <DashboardView />;
      case 'docs':
        return <DocsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen roombook-mesh-bg flex flex-col font-sans relative overflow-x-hidden">
      {/* Ambient Atmosphere Orbs (DESIGN.md Section 2.2) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 no-print">
        <div
          className="absolute -top-24 -left-16 w-80 h-80 rounded-full blur-3xl opacity-70"
          style={{
            background: 'radial-gradient(circle, rgba(13,148,136,0.22) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute top-1/3 -right-24 w-96 h-96 rounded-full blur-3xl opacity-70"
          style={{
            background: 'radial-gradient(circle, rgba(14,165,233,0.18) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute -bottom-24 left-1/3 w-96 h-96 rounded-full blur-3xl opacity-60"
          style={{
            background: 'radial-gradient(circle, rgba(20,184,166,0.15) 0%, transparent 70%)',
          }}
        />
      </div>

      {/* Top Glass Navigation Bar */}
      <Navbar onToggleSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)} />

      {/* Body Layout: Glass Sidebar + Main Content (pt-16 compensates fixed 64px Navbar) */}
      <div className="flex-1 flex w-full pt-16 relative z-10">
        <Sidebar
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        <main className="flex-1 lg:pl-64 flex flex-col min-w-0">
          <div className="p-4 sm:p-6 lg:p-8 pb-28 lg:pb-10 max-w-7xl w-full mx-auto flex-1">
            {renderActiveView()}
          </div>
        </main>
      </div>

      {/* Mobile Floating Glass Bottom Dock + Center FAB (DESIGN.md Section 5.1) */}
      <nav
        aria-label="Navigasi Cepat Mobile"
        className="lg:hidden fixed bottom-4 left-4 right-4 z-30 glass-dock rounded-[28px] px-3 py-2 flex items-center justify-around no-print"
      >
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-2xl text-[10px] font-bold transition-colors ${
            activeTab === 'dashboard' ? 'text-brand-teal' : 'text-slate-500'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Beranda</span>
        </button>

        <button
          onClick={() => setActiveTab('catalog')}
          className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-2xl text-[10px] font-bold transition-colors ${
            activeTab === 'catalog' ? 'text-brand-teal' : 'text-slate-500'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>Ruangan</span>
        </button>

        {/* Center Floating Action Button */}
        <button
          onClick={() => setActiveTab('new_booking')}
          aria-label="Ajukan Reservasi Baru"
          className="-mt-7 w-12 h-12 rounded-full btn-teal border-2 border-white flex items-center justify-center shadow-teal-glow"
        >
          <Plus className="w-5 h-5 text-white" />
        </button>

        <button
          onClick={() => setActiveTab('availability')}
          className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-2xl text-[10px] font-bold transition-colors ${
            activeTab === 'availability' ? 'text-brand-teal' : 'text-slate-500'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>Kalender</span>
        </button>

        <button
          onClick={() => setActiveTab(isAdmin ? 'approvals' : 'my_bookings')}
          className={`relative flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-2xl text-[10px] font-bold transition-colors ${
            activeTab === (isAdmin ? 'approvals' : 'my_bookings')
              ? 'text-brand-teal'
              : 'text-slate-500'
          }`}
        >
          {isAdmin ? <CheckSquare2 className="w-4 h-4" /> : <Clock3 className="w-4 h-4" />}
          <span>{isAdmin ? 'Persetujuan' : 'Reservasi'}</span>
          {pendingCount > 0 && (
            <span className="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center">
              {pendingCount}
            </span>
          )}
        </button>
      </nav>
    </div>
  );
}
