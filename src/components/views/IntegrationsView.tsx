'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { IntegrationEventType, IntegrationWebhookConfig } from '@/types';
import {
  MessageSquare,
  Send,
  CheckCircle2,
  BellRing,
  Link2,
  History,
  Power,
  AlertTriangle,
  XCircle,
} from 'lucide-react';

const ALL_EVENTS: Array<{ key: IntegrationEventType; label: string }> = [
  { key: 'BOOKING_CREATED', label: 'Booking Baru' },
  { key: 'BOOKING_APPROVED', label: 'Booking Disetujui' },
  { key: 'BOOKING_REJECTED', label: 'Booking Ditolak' },
  { key: 'CHECK_IN', label: 'QR Check-In Sukses' },
  { key: 'AUTO_RELEASE', label: 'Auto-Release Ghost (15m)' },
  { key: 'GUILD_AGENDA', label: 'Agenda Guild Baru' },
  { key: 'ACADEMIC_SYNC', label: 'Sinkronisasi SIAKAD' },
  { key: 'REPORT_SUMMARY', label: 'Ringkasan Laporan Sarpras' },
];

export const IntegrationsView = () => {
  const { integrations, externalLogs, saveIntegration, dispatchExternalNotification, addToast } =
    useApp();
  const [testingChannel, setTestingChannel] = useState<string | null>(null);
  const [editing, setEditing] = useState<Record<string, IntegrationWebhookConfig>>({});

  const discordIntegrations = integrations.filter((cfg) => cfg.channel === 'DISCORD');
  const discordLogs = externalLogs.filter((log) => log.channel === 'DISCORD');

  const getDraft = (cfg: IntegrationWebhookConfig) => editing[cfg.id] || cfg;

  const updateDraft = (cfg: IntegrationWebhookConfig, patch: Partial<IntegrationWebhookConfig>) => {
    setEditing((prev) => ({
      ...prev,
      [cfg.id]: { ...getDraft(cfg), ...patch },
    }));
  };

  const toggleEvent = (cfg: IntegrationWebhookConfig, ev: IntegrationEventType) => {
    const draft = getDraft(cfg);
    const exists = draft.events.includes(ev);
    const nextEvents = exists
      ? draft.events.filter((e) => e !== ev)
      : [...draft.events, ev];
    updateDraft(cfg, { events: nextEvents });
  };

  const handleTestSend = async (cfg: IntegrationWebhookConfig) => {
    const draft = getDraft(cfg);
    setTestingChannel(cfg.id);
    try {
      saveIntegration(draft);
      const res = await dispatchExternalNotification(
        'GUILD_AGENDA',
        `Uji Koneksi Bot Discord GuildSpace`,
        `Halo ${draft.targetGroup}! Integrasi notifikasi otomatis jadwal, persetujuan booking, dan anti ghost-booking 15 menit aktif terhubung.`,
        {
          channelFilter: 'DISCORD',
          forceTest: true,
          overrideConfig: draft,
        }
      );

      if (res.status === 'SENT') {
        addToast(res.note || 'Pesan uji berhasil terkirim LIVE ke Discord!', 'success');
      } else if (res.status === 'FAILED') {
        addToast(res.note || 'Gagal mengirim pesan uji ke Discord.', 'error');
      } else {
        addToast(
          res.note ||
            'Terkirim dalam mode SIMULASI. Masukkan Discord Webhook URL asli untuk kirim live.',
          'warning'
        );
      }
    } finally {
      setTestingChannel(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
          Integrasi Bot Discord
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-1">
          Kurangi hambatan adopsi (low-friction): kirim notifikasi agenda komunitas, status persetujuan ruang, dan peringatan auto-release langsung ke server Discord mahasiswa secara gratis melalui Discord Webhook.
        </p>
      </div>

      {/* Discord Channel Card */}
      <div className="grid grid-cols-1 gap-6 max-w-2xl">
        {discordIntegrations.map((cfg) => {
          const draft = getDraft(cfg);

          return (
            <div key={cfg.id} className="p-6 rounded-[24px] glass-card space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-extrabold text-xs shadow-sm bg-gradient-to-br from-indigo-600 to-violet-600">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">{draft.label}</h2>
                    <span className="text-[11px] font-mono text-slate-500">DISCORD BOT</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const updated = { ...draft, enabled: !draft.enabled };
                    updateDraft(cfg, { enabled: updated.enabled });
                    saveIntegration(updated);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold flex items-center gap-1.5 border ${
                    draft.enabled
                      ? 'bg-emerald-500/15 text-emerald-800 border-emerald-300'
                      : 'bg-slate-200/80 text-slate-600 border-slate-300'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{draft.enabled ? 'Aktif' : 'Nonaktif'}</span>
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Channel Discord Tujuan
                  </label>
                  <input
                    value={draft.targetGroup}
                    onChange={(e) => updateDraft(cfg, { targetGroup: e.target.value })}
                    placeholder="#pengumuman-ruang-guildspace"
                    className="w-full px-3.5 py-2 rounded-xl glass-input"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                    <Link2 className="w-3.5 h-3.5 text-brand-teal" />
                    Discord Webhook URL
                  </label>
                  <input
                    value={draft.webhookUrl}
                    onChange={(e) => updateDraft(cfg, { webhookUrl: e.target.value })}
                    placeholder="https://discord.com/api/webhooks/..."
                    className="w-full px-3.5 py-2 rounded-xl glass-input font-mono text-[11px]"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 flex items-center gap-1 mb-1.5">
                    <BellRing className="w-3.5 h-3.5 text-brand-teal" />
                    Pemicu Notifikasi Otomatis
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_EVENTS.map((ev) => {
                      const active = draft.events.includes(ev.key);
                      return (
                        <button
                          key={ev.key}
                          type="button"
                          onClick={() => toggleEvent(cfg, ev.key)}
                          className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border transition-all ${
                            active
                              ? 'bg-brand-teal text-white border-brand-teal'
                              : 'bg-white/70 text-slate-600 border-slate-200 hover:bg-white'
                          }`}
                        >
                          {ev.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => saveIntegration(draft)}
                  className="flex-1 py-2.5 rounded-xl glass-pill hover:bg-white text-slate-800 text-xs font-bold"
                >
                  Simpan Konfigurasi
                </button>
                <button
                  type="button"
                  disabled={testingChannel === cfg.id}
                  onClick={() => handleTestSend(cfg)}
                  className="flex-1 py-2.5 rounded-xl btn-teal text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{testingChannel === cfg.id ? 'Mengirim...' : 'Uji Kirim Pesan'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Delivery Logs */}
      <div className="p-6 rounded-[24px] glass-card space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <History className="w-4 h-4 text-brand-teal" />
          Log Pengiriman Notifikasi Discord ({discordLogs.length})
        </h3>

        <div className="space-y-2.5">
          {discordLogs.map((log) => (
            <div
              key={log.id}
              className="p-3.5 rounded-2xl bg-white/80 border border-slate-200/80 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500/15 text-indigo-800">
                    DISCORD
                  </span>
                  <span className="font-bold text-slate-900">{log.title}</span>
                  <span className="text-slate-500 font-mono">→ {log.recipient}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      log.status === 'SENT'
                        ? 'bg-emerald-500/15 text-emerald-800'
                        : log.status === 'FAILED'
                        ? 'bg-rose-500/15 text-rose-800'
                        : 'bg-amber-500/15 text-amber-800'
                    }`}
                  >
                    {log.status === 'SENT' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : log.status === 'FAILED' ? (
                      <XCircle className="w-3 h-3" />
                    ) : (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {log.status}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {new Date(log.createdAt).toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
              <pre className="text-[11px] font-mono text-slate-600 whitespace-pre-wrap bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                {log.payloadPreview}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
