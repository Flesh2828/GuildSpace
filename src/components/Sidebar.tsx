'use client';

import React from 'react';
import { useApp } from '@/context/AppContext';
import { getRoleDisplayLabel, isAdminRole, isPengelolaRole } from '@/lib/authHelpers';
import {
  LayoutDashboard,
  Building,
  CalendarDays,
  PlusCircle,
  Clock3,
  CheckSquare2,
  Settings2,
  BarChart3,
  BookOpen,
  RotateCcw,
  Sparkles,
  Users,
  RefreshCw,
  MessageSquare,
  UserCheck,
} from 'lucide-react';

interface SidebarProps {
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar = ({ isOpenMobile, onCloseMobile }: SidebarProps) => {
  const {
    currentUser,
    activeTab,
    setActiveTab,
    reservations,
    verificationRequests,
    guilds,
    unavailabilities,
    resetAllData,
  } = useApp();

  const pendingApprovalsCount = reservations.filter((r) => r.status === 'PENDING').length;
  const pendingVerificationsCount = verificationRequests.filter(
    (u) => u.verificationStatus === 'PENDING'
  ).length;
  const myPendingCount = reservations.filter(
    (r) => r.userId === currentUser.id && r.status === 'PENDING'
  ).length;
  const isPengelola = isPengelolaRole(currentUser.role);
  const isAdmin = isAdminRole(currentUser.role);

  const handleNavClick = (tabKey: string) => {
    setActiveTab(tabKey);
    if (onCloseMobile) onCloseMobile();
  };

  type AccessTier = 'all' | 'pengelola' | 'admin';

  const navItems: {
    key: string;
    label: string;
    icon: React.ReactNode;
    badge: string | null;
    badgeColor?: string;
    access: AccessTier;
  }[] = [
    {
      key: 'dashboard',
      label: 'Beranda',
      icon: <LayoutDashboard className="w-4 h-4" />,
      badge: null,
      access: 'all',
    },
    {
      key: 'guild_hub',
      label: 'Guild Hub',
      icon: <Users className="w-4 h-4" />,
      badge: guilds.length > 0 ? `${guilds.length} Guild` : null,
      badgeColor: 'bg-teal-500/15 text-teal-800 border border-teal-200/80',
      access: 'all',
    },
    {
      key: 'catalog',
      label: 'Katalog Ruangan',
      icon: <Building className="w-4 h-4" />,
      badge: null,
      access: 'all',
    },
    {
      key: 'availability',
      label: 'Kalender Jadwal',
      icon: <CalendarDays className="w-4 h-4" />,
      badge: null,
      access: 'all',
    },
    {
      key: 'new_booking',
      label: 'Formulir Reservasi',
      icon: <PlusCircle className="w-4 h-4" />,
      badge: null,
      access: 'all',
    },
    {
      key: 'my_bookings',
      label: 'Reservasi Saya',
      icon: <Clock3 className="w-4 h-4" />,
      badge: myPendingCount > 0 ? `${myPendingCount}` : null,
      badgeColor: 'bg-amber-500/15 text-amber-900 border border-amber-300/80',
      access: 'all',
    },
    {
      key: 'integrations',
      label: 'Bot Discord',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: 'Live',
      badgeColor: 'bg-indigo-500/15 text-indigo-800 border border-indigo-200/80',
      access: 'all',
    },
    // Admin Sarpras & Akademik (SIAKAD) Items
    {
      key: 'approvals',
      label: 'Persetujuan',
      icon: <CheckSquare2 className="w-4 h-4" />,
      badge: pendingApprovalsCount > 0 ? `${pendingApprovalsCount} Antrean` : null,
      badgeColor: 'bg-rose-500 text-white font-extrabold animate-pulse',
      access: 'admin',
    },
    {
      key: 'identity_verifications',
      label: 'Verifikasi Akun UII',
      icon: <UserCheck className="w-4 h-4" />,
      badge:
        pendingVerificationsCount > 0 ? `${pendingVerificationsCount} Baru` : null,
      badgeColor: 'bg-amber-500 text-white font-extrabold animate-pulse',
      access: 'admin',
    },
    {
      key: 'academic_sync',
      label: 'Sinkron SIAKAD',
      icon: <RefreshCw className="w-4 h-4" />,
      badge: unavailabilities.length > 0 ? `${unavailabilities.length} Slot` : null,
      badgeColor: 'bg-sky-500/15 text-sky-800 border border-sky-200/80',
      access: 'pengelola',
    },
    {
      key: 'room_management',
      label: 'Kelola Ruangan',
      icon: <Settings2 className="w-4 h-4" />,
      badge: null,
      access: 'admin',
    },
    {
      key: 'reports',
      label: 'Laporan & Statistik',
      icon: <BarChart3 className="w-4 h-4" />,
      badge: null,
      access: 'admin',
    },
    // General
    {
      key: 'docs',
      label: 'Dokumentasi Sistem',
      icon: <BookOpen className="w-4 h-4" />,
      badge: '15 Docs',
      badgeColor: 'bg-teal-500/15 text-teal-800 border border-teal-200/80',
      access: 'all',
    },
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm z-40 lg:hidden no-print"
        />
      )}

      <aside
        className={`fixed top-16 bottom-0 left-0 z-40 w-64 bg-white/70 backdrop-blur-2xl border-r border-white/90 shadow-glass-card flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 no-print ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-3.5 space-y-4 overflow-y-auto flex-1">
          {/* Role Status Tag */}
          <div className="p-3 rounded-2xl glass-card border-l-4 border-l-brand-teal">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Portal Akses Aktif
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-brand-teal" />
                {getRoleDisplayLabel(currentUser.role)}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 border border-emerald-300/80 font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Synced
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 py-1">
              Menu Navigasi
            </div>
            {navItems.map((item) => {
              if (item.access === 'admin' && !isAdmin) return null;
              if (item.access === 'pengelola' && !isPengelola) return null;

              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => handleNavClick(item.key)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-2xl text-xs font-semibold transition-all duration-150 group ${
                    isActive
                      ? 'btn-teal text-white'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex-shrink-0 transition-colors ${
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-brand-teal'
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold tabular-nums whitespace-nowrap flex-shrink-0 ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : item.badgeColor || 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer with Reset Sample Data */}
        <div className="p-4 border-t border-white/80">
          <button
            onClick={() => {
              if (confirm('Reset semua data reservasi dan ruangan ke contoh awal?')) {
                resetAllData();
              }
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 glass-pill hover:bg-white/85 rounded-xl transition-colors"
            title="Kembalikan data ke awal untuk pengujian ulang"
          >
            <RotateCcw className="w-3.5 h-3.5 text-brand-teal" />
            <span>Reset Data Sampel</span>
          </button>
          <div className="mt-2.5 text-center text-[10px] text-slate-500 font-medium">
            GuildSpace Glassmorphism v3.2 &copy; 2026
          </div>
        </div>
      </aside>
    </>
  );
};
