'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { UserRole } from '@/types';
import { getRoleDisplayLabel } from '@/lib/authHelpers';
import { NotificationDropdown } from './NotificationDropdown';
import { EditProfileModal } from './EditProfileModal';
import { LogoutConfirmModal } from './LogoutConfirmModal';
import {
  Bell,
  ShieldCheck,
  GraduationCap,
  Briefcase,
  UserCheck,
  Menu,
  LogOut,
  CheckCircle2,
  Pencil,
} from 'lucide-react';

interface NavbarProps {
  onToggleSidebar?: () => void;
}

export const Navbar = ({ onToggleSidebar }: NavbarProps) => {
  const { currentUser, unreadNotifCount } = useApp();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'ADMIN':
        return 'bg-rose-500/10 text-rose-800 border-rose-200/80';
      case 'DOSEN':
        return 'bg-indigo-500/10 text-indigo-800 border-indigo-200/80';
      case 'MAHASISWA':
        return 'bg-teal-500/15 text-teal-800 border-teal-200/90';
      case 'STAF':
        return 'bg-amber-500/15 text-amber-900 border-amber-200/90';
    }
  };

  const getRoleIcon = (role: UserRole) => {
    switch (role) {
      case 'ADMIN':
        return <ShieldCheck className="w-3.5 h-3.5 text-rose-600" />;
      case 'DOSEN':
        return <GraduationCap className="w-3.5 h-3.5 text-indigo-600" />;
      case 'STAF':
        return <Briefcase className="w-3.5 h-3.5 text-amber-600" />;
      case 'MAHASISWA':
      default:
        return <UserCheck className="w-3.5 h-3.5 text-teal-600" />;
    }
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-30 w-full bg-white/80 backdrop-blur-xl border-b border-white/90 shadow-glass-card transition-all no-print">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left Side: Brand Logo and Mobile Menu */}
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSidebar}
            className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-white/70 transition-colors"
            title="Buka Navigasi"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <img
              src="/guildspace-logo.png"
              alt="GuildSpace Logo"
              className="w-10 h-10 rounded-2xl object-cover shadow-sm"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight text-slate-900">
                  GuildSpace
                </span>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-brand-mint text-brand-tealDark border border-teal-200/80">
                  Smart Hub
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Smart Room Reservation &amp; Decision Intelligence
              </p>
            </div>
          </div>
        </div>

        {/* Right Side: Verified Role Badge, Notifications, Profile & Logout */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className={`px-3 py-1.5 rounded-2xl border flex items-center gap-1.5 text-xs font-bold ${getRoleBadge(
              currentUser.role
            )}`}
            title="Hak akses diverifikasi oleh Supabase Auth & RLS"
          >
            {getRoleIcon(currentUser.role)}
            <span className="hidden sm:inline">{getRoleDisplayLabel(currentUser.role)}</span>
            <span className="sm:hidden">{currentUser.role}</span>
          </div>

          {/* Notification Bell */}
          <div className="relative">
            <button
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className="relative p-2.5 rounded-xl glass-pill text-slate-600 hover:text-brand-teal transition-colors"
              title="Notifikasi"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-extrabold rounded-full flex items-center justify-center ring-2 ring-white animate-pulse">
                  {unreadNotifCount}
                </span>
              )}
            </button>
            <NotificationDropdown isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
          </div>

          {/* User Profile Summary (Click to Edit) & Logout */}
          <div className="flex items-center gap-2 pl-2 sm:pl-3 border-l border-slate-200/80">
            <button
              type="button"
              onClick={() => setIsEditProfileOpen(true)}
              className="flex items-center gap-2.5 p-1 pr-2 rounded-2xl hover:bg-white/80 border border-transparent hover:border-teal-200/80 transition-all group text-left"
              title="Klik untuk edit nama tampilan & foto profil"
            >
              <div className="relative">
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover ring-2 ring-teal-500/30 group-hover:ring-brand-teal transition-all"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full btn-teal text-white font-extrabold text-xs flex items-center justify-center ring-2 ring-teal-500/30">
                    {currentUser.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <span
                  title="Edit Profil"
                  className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 group-hover:bg-brand-teal text-white flex items-center justify-center shadow transition-colors"
                >
                  <CheckCircle2 className="w-2.5 h-2.5 group-hover:hidden" />
                  <Pencil className="w-2.5 h-2.5 hidden group-hover:block" />
                </span>
              </div>

              <div className="hidden md:block text-left">
                <div className="text-xs font-bold text-slate-900 leading-tight flex items-center gap-1.5">
                  <span className="truncate max-w-[150px] group-hover:text-brand-tealDark transition-colors">
                    {currentUser.name}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 truncate max-w-[170px] mt-0.5">
                  {currentUser.email}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsLogoutModalOpen(true)}
              className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50/80 transition-colors"
              title="Keluar (Logout)"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
      </header>

      <EditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
      />

      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
      />
    </>
  );
};
