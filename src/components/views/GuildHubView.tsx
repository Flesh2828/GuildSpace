'use client';

import React, { useState, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { GuildCategory, GuildMemberRole } from '@/types';
import {
  Users,
  Plus,
  CalendarPlus,
  Building,
  Shield,
  KeyRound,
  LogOut,
  CheckCircle2,
  Send,
  X,
  Sparkles,
  MessageSquare,
} from 'lucide-react';

export const GuildHubView = () => {
  const {
    currentUser,
    guilds,
    rooms,
    reservations,
    createGuild,
    joinGuild,
    leaveGuild,
    updateGuildMemberRole,
    addGuildAgenda,
    setBookingSlotPrefill,
    setActiveTab,
  } = useApp();

  const [selectedGuildId, setSelectedGuildId] = useState<string>(guilds[0]?.id || '');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAgendaModal, setShowAgendaModal] = useState(false);

  // Create guild state
  const [gName, setGName] = useState('');
  const [gCategory, setGCategory] = useState<GuildCategory>('KOMUNITAS');
  const [gDesc, setGDesc] = useState('');
  const [gDiscord, setGDiscord] = useState('');
  const [gWa, setGWa] = useState('');

  // Create agenda state
  const [aTitle, setATitle] = useState('');
  const [aDesc, setADesc] = useState('');
  const [aDate, setADate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [aStart, setAStart] = useState('14:00');
  const [aEnd, setAEnd] = useState('16:00');
  const [aNotifyExternal, setANotifyExternal] = useState(true);

  const selectedGuild = useMemo(
    () => guilds.find((g) => g.id === selectedGuildId) || guilds[0] || null,
    [guilds, selectedGuildId]
  );

  const myMembership = useMemo(
    () => selectedGuild?.members.find((m) => m.userId === currentUser.id),
    [selectedGuild, currentUser.id]
  );

  const canManageGuild =
    currentUser.role === 'ADMIN' ||
    myMembership?.role === 'LEADER' ||
    myMembership?.role === 'ADMIN';

  const handleCreateGuild = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createGuild({
      name: gName,
      category: gCategory,
      description: gDesc,
      discordWebhookUrl: gDiscord,
      whatsappGroupId: gWa,
    });
    if (res.success && res.guild) {
      setSelectedGuildId(res.guild.id);
      setShowCreateModal(false);
      setGName('');
      setGDesc('');
      setGDiscord('');
      setGWa('');
    }
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCodeInput.trim()) return;
    const res = joinGuild(inviteCodeInput);
    if (res.success && res.guild) {
      setSelectedGuildId(res.guild.id);
      setInviteCodeInput('');
    }
  };

  const handleCreateAgenda = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGuild || !aTitle.trim()) return;
    const startIso = new Date(`${aDate}T${aStart}:00`).toISOString();
    const endIso = new Date(`${aDate}T${aEnd}:00`).toISOString();
    const res = addGuildAgenda(selectedGuild.id, {
      title: aTitle.trim(),
      description: aDesc.trim(),
      startTime: startIso,
      endTime: endIso,
      notifyExternal: aNotifyExternal,
    });
    if (res.success) {
      setShowAgendaModal(false);
      setATitle('');
      setADesc('');
    }
  };

  const handleBookRoomForAgenda = (
    guildId: string,
    guildName: string,
    agendaId: string,
    title: string,
    startIso: string,
    endIso: string
  ) => {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const dateStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(start.getDate()).padStart(2, '0')}`;
    const startH = `${String(start.getHours()).padStart(2, '0')}:${String(
      start.getMinutes()
    ).padStart(2, '0')}`;
    const endH = `${String(end.getHours()).padStart(2, '0')}:${String(
      end.getMinutes()
    ).padStart(2, '0')}`;

    setBookingSlotPrefill({
      date: dateStr,
      startTime: startH,
      endTime: endH,
      purpose: title,
      organization: guildName,
      guildId,
      agendaId,
    });
    setActiveTab('new_booking');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-mint text-brand-tealDark text-[10px] font-extrabold uppercase tracking-wider mb-1">
            <Sparkles className="w-3 h-3" />
            Modul Komunitas &amp; Agenda Terpadu
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Guild Hub — Manajemen Komunitas &amp; Ruang
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Buat atau gabung komunitas mahasiswa/UKM/tim proyek, kelola peran anggota, bagikan agenda, dan langsung booking ruangan dalam satu alur.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2.5 rounded-2xl btn-teal font-bold text-xs flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Guild Baru</span>
        </button>
      </div>

      {/* Join by Invite Code Bar */}
      <form
        onSubmit={handleJoinByCode}
        className="p-4 rounded-[22px] glass-card flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
          <KeyRound className="w-4 h-4 text-brand-teal flex-shrink-0" />
          <span>Gabung via Kode Undangan:</span>
        </div>
        <input
          type="text"
          value={inviteCodeInput}
          onChange={(e) => setInviteCodeInput(e.target.value)}
          placeholder="Contoh: DPM-2026, AIDS-2026, SENI-2026"
          className="flex-1 px-3.5 py-2 rounded-xl glass-input text-xs font-mono text-slate-900"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-xl btn-teal text-xs font-bold whitespace-nowrap"
        >
          Gabung Guild
        </button>
      </form>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Guild List */}
        <div className="lg:col-span-4 space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
            Daftar Komunitas Kampus ({guilds.length})
          </h2>
          {guilds.map((guild) => {
            const isMember = guild.members.some((m) => m.userId === currentUser.id);
            const isSelected = selectedGuild?.id === guild.id;
            return (
              <button
                key={guild.id}
                onClick={() => setSelectedGuildId(guild.id)}
                className={`w-full text-left p-4 rounded-[22px] transition-all border ${
                  isSelected
                    ? 'bg-gradient-to-br from-brand-tealDark to-brand-teal text-white border-teal-400 shadow-teal-glow'
                    : 'glass-card hover:bg-white/90 text-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-brand-mint text-brand-tealDark'
                    }`}
                  >
                    {guild.category}
                  </span>
                  {isMember && (
                    <span
                      className={`text-[10px] font-bold flex items-center gap-1 ${
                        isSelected ? 'text-teal-100' : 'text-emerald-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Anggota
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-extrabold leading-snug">{guild.name}</h3>
                <p
                  className={`text-[11px] line-clamp-2 mt-1 ${
                    isSelected ? 'text-teal-50/90' : 'text-slate-600'
                  }`}
                >
                  {guild.description}
                </p>
                <div
                  className={`flex items-center justify-between mt-3 pt-2 border-t text-[10px] font-mono ${
                    isSelected
                      ? 'border-white/20 text-teal-100'
                      : 'border-slate-200/80 text-slate-500'
                  }`}
                >
                  <span>{guild.members.length} Anggota • {guild.agendas.length} Agenda</span>
                  <span>Kode: {guild.inviteCode}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Guild Details, Agendas & Members */}
        <div className="lg:col-span-8 space-y-5">
          {selectedGuild ? (
            <>
              {/* Guild Banner */}
              <div className="p-6 rounded-[24px] glass-card space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-mint text-brand-tealDark text-[10px] font-extrabold">
                        {selectedGuild.category}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full glass-pill text-[10px] font-mono font-bold text-slate-700">
                        Kode Undangan: {selectedGuild.inviteCode}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                      {selectedGuild.name}
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {selectedGuild.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {myMembership ? (
                      <>
                        <button
                          onClick={() => setShowAgendaModal(true)}
                          className="px-3.5 py-2 rounded-xl btn-teal text-xs font-bold flex items-center gap-1.5"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>Buat Agenda</span>
                        </button>
                        <button
                          onClick={() => leaveGuild(selectedGuild.id)}
                          className="px-3 py-2 rounded-xl bg-white/80 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Keluar</span>
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => joinGuild(selectedGuild.id)}
                        className="px-4 py-2 rounded-xl btn-teal text-xs font-bold flex items-center gap-1.5"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Gabung Komunitas</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* External Channel Badges */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-500/10 text-indigo-800 border border-indigo-200 font-semibold">
                    <MessageSquare className="w-3.5 h-3.5" />
                    Discord: {selectedGuild.discordWebhookUrl ? 'Webhook Terhubung' : 'Belum diatur'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 text-emerald-800 border border-emerald-200 font-semibold">
                    <Send className="w-3.5 h-3.5" />
                    WhatsApp: {selectedGuild.whatsappGroupId || 'Belum diatur'}
                  </span>
                </div>
              </div>

              {/* Agendas & Room Booking Link */}
              <div className="p-6 rounded-[24px] glass-card space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <CalendarPlus className="w-4 h-4 text-brand-teal" />
                    Agenda Kegiatan &amp; Reservasi Ruang Terhubung ({selectedGuild.agendas.length})
                  </h3>
                </div>

                {selectedGuild.agendas.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-white/60 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    Belum ada agenda terjadwal. Buat agenda baru untuk mengundang anggota sekaligus memesan ruang fisik!
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedGuild.agendas.map((agenda) => {
                      const linkedRes = reservations.find((r) => r.id === agenda.reservationId);
                      const linkedRoom = rooms.find(
                        (rm) => rm.id === (linkedRes?.roomId || agenda.roomId)
                      );
                      return (
                        <div
                          key={agenda.id}
                          className="p-4 rounded-2xl bg-white/80 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                                {agenda.title}
                              </h4>
                              {linkedRes ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-800 border border-emerald-300">
                                  Ruang Terbooking ({linkedRes.id} • {linkedRes.status})
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-900 border border-amber-300">
                                  Belum Ada Reservasi Ruang
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600">{agenda.description}</p>
                            <div className="text-[11px] font-mono text-slate-500 flex flex-wrap gap-3 pt-0.5">
                              <span>
                                🕒 {new Date(agenda.startTime).toLocaleString('id-ID')}
                              </span>
                              {linkedRoom && (
                                <span className="text-brand-tealDark font-bold">
                                  📍 {linkedRoom.name}
                                </span>
                              )}
                            </div>
                          </div>

                          {!linkedRes && myMembership && (
                            <button
                              onClick={() =>
                                handleBookRoomForAgenda(
                                  selectedGuild.id,
                                  selectedGuild.name,
                                  agenda.id,
                                  agenda.title,
                                  agenda.startTime,
                                  agenda.endTime
                                )
                              }
                              className="px-3.5 py-2 rounded-xl btn-teal text-xs font-bold flex items-center gap-1.5 self-start sm:self-center whitespace-nowrap"
                            >
                              <Building className="w-3.5 h-3.5" />
                              <span>Booking Ruangan</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Members & Role Management */}
              <div className="p-6 rounded-[24px] glass-card space-y-4">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-brand-teal" />
                  Anggota &amp; Peran Komunitas ({selectedGuild.members.length})
                </h3>

                <div className="divide-y divide-slate-200/70">
                  {selectedGuild.members.map((member) => (
                    <div
                      key={member.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">
                          {member.userName}
                          {member.userId === currentUser.id && (
                            <span className="ml-2 text-[10px] text-brand-teal">(Anda)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {member.userEmail}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {canManageGuild && member.userId !== currentUser.id ? (
                          <select
                            value={member.role}
                            onChange={(e) =>
                              updateGuildMemberRole(
                                selectedGuild.id,
                                member.userId,
                                e.target.value as GuildMemberRole
                              )
                            }
                            className="px-2.5 py-1 rounded-xl glass-input text-[11px] font-bold text-slate-800"
                          >
                            <option value="LEADER">LEADER (Ketua)</option>
                            <option value="ADMIN">ADMIN (Pengurus)</option>
                            <option value="MEMBER">MEMBER (Anggota)</option>
                          </select>
                        ) : (
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                              member.role === 'LEADER'
                                ? 'bg-amber-500/15 text-amber-900 border border-amber-300'
                                : member.role === 'ADMIN'
                                ? 'bg-teal-500/15 text-teal-800 border border-teal-300'
                                : 'bg-slate-200/80 text-slate-700'
                            }`}
                          >
                            {member.role}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="p-10 rounded-[24px] glass-card text-center text-xs text-slate-500">
              Pilih atau buat Guild terlebih dahulu.
            </div>
          )}
        </div>
      </div>

      {/* Create Guild Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md">
          <form
            onSubmit={handleCreateGuild}
            className="glass-dock rounded-[28px] max-w-md w-full p-6 space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-extrabold text-slate-900">Buat Komunitas / Guild Baru</h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Nama Guild / Organisasi *</label>
                <input
                  required
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Contoh: Tim Proyek Sains Data Kelas B"
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Kategori</label>
                <select
                  value={gCategory}
                  onChange={(e) => setGCategory(e.target.value as GuildCategory)}
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input"
                >
                  <option value="UKM">UKM (Unit Kegiatan Mahasiswa)</option>
                  <option value="HIMPUNAN">Himpunan Mahasiswa</option>
                  <option value="KOMUNITAS">Komunitas Belajar</option>
                  <option value="TIM_PROYEK">Tim Proyek / Tugas Akhir</option>
                  <option value="LAB">Laboratorium Riset</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Deskripsi Singkat *</label>
                <textarea
                  required
                  rows={2}
                  value={gDesc}
                  onChange={(e) => setGDesc(e.target.value)}
                  placeholder="Jelaskan fokus kegiatan dan kebutuhan ruang komunitas..."
                  className="w-full px-3.5 py-2 rounded-xl glass-input"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Grup WhatsApp (Opsional)</label>
                  <input
                    value={gWa}
                    onChange={(e) => setGWa(e.target.value)}
                    placeholder="Grup WA Tim Proyek"
                    className="w-full px-3 py-2 rounded-xl glass-input"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Discord Webhook (Opsional)</label>
                  <input
                    value={gDiscord}
                    onChange={(e) => setGDiscord(e.target.value)}
                    placeholder="https://discord.com/api/webhooks/..."
                    className="w-full px-3 py-2 rounded-xl glass-input"
                  />
                </div>
              </div>
            </div>

            <button type="submit" className="w-full py-2.5 rounded-2xl btn-teal text-xs font-bold">
              Simpan &amp; Buat Guild
            </button>
          </form>
        </div>
      )}

      {/* Create Agenda Modal */}
      {showAgendaModal && selectedGuild && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md">
          <form
            onSubmit={handleCreateAgenda}
            className="glass-dock rounded-[28px] max-w-md w-full p-6 space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setShowAgendaModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-extrabold text-slate-900">
              Bagikan Agenda — {selectedGuild.name}
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Judul Kegiatan *</label>
                <input
                  required
                  value={aTitle}
                  onChange={(e) => setATitle(e.target.value)}
                  placeholder="Contoh: Rapat Persiapan Lomba Sains Data"
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={aDesc}
                  onChange={(e) => setADesc(e.target.value)}
                  placeholder="Poin bahasan dan perlengkapan yang perlu dibawa anggota..."
                  className="w-full px-3.5 py-2 rounded-xl glass-input"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={aDate}
                    onChange={(e) => setADate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl glass-input"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Mulai</label>
                  <input
                    type="time"
                    required
                    value={aStart}
                    onChange={(e) => setAStart(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl glass-input"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Selesai</label>
                  <input
                    type="time"
                    required
                    value={aEnd}
                    onChange={(e) => setAEnd(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl glass-input"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-3 rounded-xl bg-teal-500/10 border border-teal-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aNotifyExternal}
                  onChange={(e) => setANotifyExternal(e.target.checked)}
                  className="rounded text-brand-teal"
                />
                <span className="font-semibold text-teal-900">
                  Kirim pengumuman otomatis ke Bot WhatsApp &amp; Discord
                </span>
              </label>
            </div>

            <button type="submit" className="w-full py-2.5 rounded-2xl btn-teal text-xs font-bold">
              Publikasikan Agenda ke Anggota
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
