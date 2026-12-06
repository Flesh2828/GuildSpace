'use client';

import React, { useState, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { Room } from '@/types';
import {
  Search,
  Users,
  MapPin,
  Clock,
  CheckCircle2,
  Calendar,
  Layers,
  ChevronRight,
  X,
} from 'lucide-react';

export const RoomsCatalogView = () => {
  const { rooms, setActiveTab, setSelectedRoomForBooking } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState('ALL');
  const [minCapacity, setMinCapacity] = useState<number>(0);
  const [selectedFacility, setSelectedFacility] = useState<string>('ALL');
  const [previewRoom, setPreviewRoom] = useState<Room | null>(null);

  const buildings = useMemo(() => {
    const list = Array.from(new Set(rooms.map((r) => r.building.split(' Lt.')[0])));
    return ['ALL', ...list];
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      const matchesSearch =
        room.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        room.building.toLowerCase().includes(searchQuery.toLowerCase()) ||
        room.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesBuilding =
        selectedBuilding === 'ALL' || room.building.includes(selectedBuilding);

      const matchesCapacity = room.capacity >= minCapacity;

      const matchesFacility =
        selectedFacility === 'ALL' ||
        room.facilities.some((f) => f.toLowerCase().includes(selectedFacility.toLowerCase()));

      return matchesSearch && matchesBuilding && matchesCapacity && matchesFacility;
    });
  }, [rooms, searchQuery, selectedBuilding, minCapacity, selectedFacility]);

  const hasActiveFilter =
    Boolean(searchQuery) ||
    selectedBuilding !== 'ALL' ||
    minCapacity > 0 ||
    selectedFacility !== 'ALL';

  return (
    <div className="space-y-6">
      {/* Header Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Katalog &amp; Fasilitas Ruangan
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Jelajahi spesifikasi, kapasitas, dan jam operasional seluruh ruangan kampus.
          </p>
        </div>
        <div className="text-xs font-extrabold px-3.5 py-1.5 rounded-full bg-brand-mint text-brand-tealDark border border-teal-200/80 self-start sm:self-auto font-mono tabular-nums">
          {filteredRooms.length} Ruangan Tersedia
        </div>
      </div>

      {/* Glass Search & Filter Toolbar */}
      <div className="p-4 sm:p-5 rounded-glass glass-card space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Cari nama ruangan, gedung..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-3 py-2.5 text-xs rounded-2xl glass-input text-slate-900"
            />
          </div>

          <select
            value={selectedBuilding}
            onChange={(e) => setSelectedBuilding(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-2xl glass-input text-slate-800"
          >
            <option value="ALL">Semua Gedung</option>
            {buildings
              .filter((b) => b !== 'ALL')
              .map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
          </select>

          <select
            value={minCapacity}
            onChange={(e) => setMinCapacity(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-2xl glass-input text-slate-800"
          >
            <option value={0}>Semua Kapasitas</option>
            <option value={20}>Minimal 20 Orang</option>
            <option value={50}>Minimal 50 Orang</option>
            <option value={100}>Minimal 100 Orang</option>
            <option value={200}>Minimal 200+ Orang</option>
          </select>

          <div className="flex items-center">
            {hasActiveFilter ? (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedBuilding('ALL');
                  setMinCapacity(0);
                  setSelectedFacility('ALL');
                }}
                className="w-full py-2.5 px-3 text-xs font-bold rounded-2xl bg-rose-500/10 text-rose-700 border border-rose-200 hover:bg-rose-500/20 transition-colors flex items-center justify-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" />
                Reset Filter
              </button>
            ) : (
              <div className="w-full py-2.5 px-3 text-[11px] font-semibold text-slate-500 glass-pill rounded-2xl text-center">
                Tersinkronisasi dengan Supabase
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rooms Grid (DESIGN.md Section 5.3) */}
      {filteredRooms.length === 0 ? (
        <div className="p-12 text-center glass-card rounded-[24px] space-y-3">
          <Layers className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-extrabold text-slate-900">Tidak ada ruangan yang cocok</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Coba sesuaikan kata kunci pencarian atau ubah kriteria filter kapasitas dan gedung.
          </p>
          {hasActiveFilter && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedBuilding('ALL');
                setMinCapacity(0);
                setSelectedFacility('ALL');
              }}
              className="px-4 py-2 rounded-xl btn-teal text-xs font-bold"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredRooms.map((room) => {
            const isAvailable = room.status === 'ACTIVE';

            return (
              <div
                key={room.id}
                className="group rounded-[24px] glass-card overflow-hidden hover:shadow-xl hover:border-teal-300/90 transition-all duration-300 flex flex-col justify-between p-3"
              >
                <div>
                  {/* Image Header */}
                  <div className="relative h-44 w-full overflow-hidden rounded-2xl bg-slate-200">
                    <img
                      src={room.imageUrl}
                      alt={room.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />

                    {/* Top-Left Operational Status Badge */}
                    <span
                      className={`absolute top-3 left-3 px-2.5 py-1 text-[10px] font-extrabold rounded-full shadow-sm backdrop-blur-md ${
                        room.status === 'ACTIVE'
                          ? 'bg-emerald-500/90 text-white'
                          : room.status === 'MAINTENANCE'
                          ? 'bg-slate-600/90 text-white'
                          : 'bg-rose-600/90 text-white'
                      }`}
                    >
                      {room.status === 'ACTIVE'
                        ? 'ACTIVE • Siap Dipesan'
                        : room.status === 'MAINTENANCE'
                        ? 'MAINTENANCE'
                        : 'INACTIVE'}
                    </span>

                    {/* Bottom Overlay: Gedung & Capacity */}
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-white">
                      <p className="text-[11px] font-semibold text-slate-100 flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-brand-mint flex-shrink-0" />
                        <span className="truncate">
                          {room.building} (Lt. {room.floor})
                        </span>
                      </p>
                      <span className="px-2.5 py-1 text-[11px] font-mono font-bold rounded-full bg-slate-900/70 backdrop-blur-md text-white flex items-center gap-1 flex-shrink-0 tabular-nums">
                        <Users className="w-3 h-3 text-brand-mint" />
                        {room.capacity} Kursi
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-3 pt-4 space-y-3">
                    <div>
                      <h3 className="text-[15px] font-bold text-slate-900 line-clamp-1 group-hover:text-brand-teal transition-colors">
                        {room.name}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed mt-1">
                        {room.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono font-semibold text-slate-600 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-brand-teal" />
                      <span>
                        {room.openingHour} - {room.closingHour} WIB
                      </span>
                    </div>

                    {/* Glass Pill Facility Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {room.facilities.slice(0, 3).map((facility) => (
                        <span
                          key={facility}
                          className="px-2.5 py-1 text-[10px] font-bold rounded-lg glass-pill text-slate-700"
                        >
                          {facility}
                        </span>
                      ))}
                      {room.facilities.length > 3 && (
                        <span className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-brand-mint text-brand-tealDark">
                          +{room.facilities.length - 3} lainnya
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Row */}
                <div className="p-3 pt-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setSelectedRoomForBooking(room);
                        setActiveTab('new_booking');
                      }}
                      disabled={!isAvailable}
                      className="flex-1 py-2.5 px-3 rounded-2xl btn-teal font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <span>Pesan Ruangan Ini</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => {
                        setSelectedRoomForBooking(room);
                        setActiveTab('availability');
                      }}
                      className="p-2.5 rounded-2xl glass-pill hover:bg-white text-brand-tealDark transition-colors"
                      title="Cek Kalender Ketersediaan"
                    >
                      <Calendar className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    onClick={() => setPreviewRoom(room)}
                    className="w-full text-center text-[11px] font-bold text-slate-500 hover:text-brand-teal transition-colors py-0.5"
                  >
                    Lihat Spesifikasi Lengkap &rarr;
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Glass Room Detail Modal */}
      {previewRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-md">
          <div className="glass-dock rounded-[28px] max-w-xl w-full p-6 space-y-5 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setPreviewRoom(null)}
              className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-600 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>

            <img
              src={previewRoom.imageUrl}
              alt={previewRoom.name}
              className="w-full h-52 object-cover rounded-2xl shadow-sm"
            />

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded-full bg-brand-mint text-brand-tealDark">
                  Kapasitas {previewRoom.capacity} Kursi
                </span>
                <span className="text-xs font-semibold text-slate-600">
                  {previewRoom.building} (Lantai {previewRoom.floor})
                </span>
              </div>
              <h2 className="text-xl font-extrabold text-slate-900 mt-1.5">{previewRoom.name}</h2>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">{previewRoom.description}</p>

            <div className="p-4 rounded-2xl glass-pill space-y-2">
              <h4 className="text-xs font-extrabold text-slate-900">Daftar Fasilitas Lengkap:</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                {previewRoom.facilities.map((fac) => (
                  <div key={fac} className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span>{fac}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={() => {
                  setSelectedRoomForBooking(previewRoom);
                  setActiveTab('availability');
                  setPreviewRoom(null);
                }}
                className="flex-1 py-3 rounded-2xl glass-pill hover:bg-white text-slate-800 font-bold text-xs transition-colors"
              >
                Cek Ketersediaan Jam
              </button>
              <button
                onClick={() => {
                  setSelectedRoomForBooking(previewRoom);
                  setActiveTab('new_booking');
                  setPreviewRoom(null);
                }}
                disabled={previewRoom.status !== 'ACTIVE'}
                className="flex-1 py-3 rounded-2xl btn-teal font-bold text-xs"
              >
                Pesan Ruangan Ini
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
