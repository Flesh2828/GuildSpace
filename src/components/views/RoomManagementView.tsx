'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Room, RoomStatus, RoomType } from '@/types';
import {
  Building2,
  Plus,
  Edit,
  Users,
  MapPin,
  Clock,
  X,
  Search,
  Cloud,
  Upload,
  Image as ImageIcon,
  AlertCircle,
} from 'lucide-react';

interface RoomFormModalProps {
  editingRoom: Room | null;
  onClose: () => void;
  onSaveRoom: (room: Room) => void;
  uploadRoomImage: (file: File) => Promise<{ url: string; fileName: string; isRemote: boolean }>;
  addToast: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

const DEFAULT_ADD_IMAGE =
  'https://images.unsplash.com/photo-1577495508048-b635879837f1?auto=format&fit=crop&w=800&q=80';
const FALLBACK_SAVE_IMAGE =
  'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=800&q=80';

const RoomFormModal = ({
  editingRoom,
  onClose,
  onSaveRoom,
  uploadRoomImage,
  addToast,
}: RoomFormModalProps) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [formName, setFormName] = useState(editingRoom?.name ?? '');
  const [formBuilding, setFormBuilding] = useState(
    editingRoom?.building ?? 'Gedung Perkuliahan Bersama Lt. 2'
  );
  const [formFloor, setFormFloor] = useState<number>(editingRoom?.floor ?? 2);
  const [formCapacity, setFormCapacity] = useState<number>(editingRoom?.capacity ?? 40);
  const [formRoomType, setFormRoomType] = useState<RoomType>(editingRoom?.roomType || 'KELAS');
  const [formFacilities, setFormFacilities] = useState(
    editingRoom
      ? editingRoom.facilities.join(', ')
      : 'Proyektor HD, AC Split, Whiteboard, Sound Standar'
  );
  const [formStatus] = useState<RoomStatus>(editingRoom?.status ?? 'ACTIVE');
  const [formOpen, setFormOpen] = useState(editingRoom?.openingHour ?? '08:00');
  const [formClose, setFormClose] = useState(editingRoom?.closingHour ?? '17:00');
  const [formImageUrl, setFormImageUrl] = useState(editingRoom?.imageUrl ?? DEFAULT_ADD_IMAGE);
  const [debouncedPreviewUrl, setDebouncedPreviewUrl] = useState(
    editingRoom?.imageUrl ?? DEFAULT_ADD_IMAGE
  );
  const [formDesc, setFormDesc] = useState(
    editingRoom?.description ?? 'Ruangan kelas dan presentasi yang nyaman dan siap pakai.'
  );
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageLoadError, setImageLoadError] = useState(false);

  // Debounce preview image loading while typing URL so keystrokes never stutter
  useEffect(() => {
    const trimmed = formImageUrl.trim();
    if (trimmed.startsWith('data:image/') || trimmed === '') {
      setDebouncedPreviewUrl(trimmed);
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedPreviewUrl(trimmed);
      setImageLoadError(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [formImageUrl]);

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addToast('Pilih file gambar (JPG, PNG, atau WEBP).', 'error');
      e.target.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      addToast('Ukuran foto maksimal 10 MB.', 'error');
      e.target.value = '';
      return;
    }

    setIsUploadingImage(true);
    try {
      const result = await uploadRoomImage(file);
      if (result.url) {
        setFormImageUrl(result.url);
        setDebouncedPreviewUrl(result.url);
        setImageLoadError(false);
        addToast(
          result.isRemote
            ? `Foto "${result.fileName}" berhasil diunggah ke Supabase Storage.`
            : `Foto "${result.fileName}" berhasil dimuat dari perangkat.`,
          'success'
        );
      } else {
        addToast('Gagal memproses file foto.', 'error');
      }
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    const facilitiesArray = formFacilities
      .split(',')
      .map((f) => f.trim())
      .filter((f) => f.length > 0);

    const roomData: Room = {
      id: editingRoom ? editingRoom.id : `room-${Date.now()}`,
      name: formName,
      building: formBuilding,
      floor: formFloor,
      capacity: formCapacity,
      roomType: formRoomType,
      facilities: facilitiesArray.length > 0 ? facilitiesArray : ['AC', 'Proyektor'],
      status: formStatus,
      openingHour: formOpen,
      closingHour: formClose,
      imageUrl: formImageUrl.trim() || FALLBACK_SAVE_IMAGE,
      description: formDesc,
    };

    onSaveRoom(roomData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55">
      <div className="bg-white/95 border border-white shadow-2xl rounded-[28px] max-w-xl w-full p-6 sm:p-7 space-y-5 relative max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-brand-teal" />
          {editingRoom ? 'Sunting Data Ruangan' : 'Tambah Ruangan Baru'}
        </h3>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="font-bold text-slate-700">Nama Ruangan *</label>
            <input
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-teal/40 text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="font-bold text-slate-700">Gedung / Lokasi *</label>
              <input
                type="text"
                required
                value={formBuilding}
                onChange={(e) => setFormBuilding(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-teal/40 text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-700">Tipe ML</label>
              <select
                value={formRoomType}
                onChange={(e) => setFormRoomType(e.target.value as RoomType)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-teal/40"
              >
                <option value="KELAS">KELAS</option>
                <option value="LAB">LAB</option>
                <option value="AUDITORIUM">AUDITORIUM</option>
                <option value="RAPAT">RAPAT</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="font-bold text-slate-700">Lantai</label>
              <input
                type="number"
                min={1}
                value={formFloor}
                onChange={(e) => setFormFloor(parseInt(e.target.value, 10) || 1)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-teal/40"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-700">Kapasitas</label>
              <input
                type="number"
                min={1}
                value={formCapacity}
                onChange={(e) => setFormCapacity(parseInt(e.target.value, 10) || 1)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-teal/40"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-700">Buka</label>
              <input
                type="text"
                value={formOpen}
                onChange={(e) => setFormOpen(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-teal/40"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-700">Tutup</label>
              <input
                type="text"
                value={formClose}
                onChange={(e) => setFormClose(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-teal/40"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700">
              Daftar Fasilitas (Pisahkan dengan koma)
            </label>
            <input
              type="text"
              value={formFacilities}
              onChange={(e) => setFormFacilities(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-teal/40 text-slate-900"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="font-bold text-slate-700 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-brand-teal" />
                <span>Foto Ruangan (Upload atau URL Gambar)</span>
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleImageFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isUploadingImage}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-brand-teal/10 hover:bg-brand-teal/20 text-brand-tealDark font-bold text-[11px] flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isUploadingImage ? 'Mengunggah...' : 'Upload Foto dari Perangkat'}</span>
              </button>
            </div>

            <div className="relative h-36 w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 flex items-center justify-center">
              {debouncedPreviewUrl && !imageLoadError ? (
                <img
                  src={debouncedPreviewUrl}
                  alt="Pratinjau foto ruangan"
                  onError={() => setImageLoadError(true)}
                  onLoad={() => setImageLoadError(false)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="p-4 text-center space-y-1">
                  <AlertCircle className="w-5 h-5 text-amber-500 mx-auto" />
                  <p className="text-[11px] font-bold text-slate-700">
                    {debouncedPreviewUrl
                      ? 'Gambar tidak dapat dimuat dari URL ini'
                      : 'Belum ada foto ruangan dipilih'}
                  </p>
                  <p className="text-[10px] text-slate-500 max-w-sm mx-auto">
                    {debouncedPreviewUrl
                      ? 'Gunakan tombol "Upload Foto dari Perangkat" di atas, atau klik kanan gambar di Pinterest/Google lalu pilih "Copy image address" (bukan Copy link halaman).'
                      : 'Klik "Upload Foto dari Perangkat" atau tempel URL gambar langsung (.jpg/.png/.webp).'}
                  </p>
                </div>
              )}
            </div>

            <input
              type="text"
              value={formImageUrl.startsWith('data:image/') ? '' : formImageUrl}
              placeholder={
                formImageUrl.startsWith('data:image/')
                  ? 'Foto berhasil dimuat dari perangkat (tempel URL baru jika ingin mengganti)'
                  : 'Atau tempel URL gambar langsung (contoh: https://i.pinimg.com/...jpg)'
              }
              onChange={(e) => {
                setFormImageUrl(e.target.value);
                setImageLoadError(false);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-teal/40 text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-slate-700">Deskripsi Ruangan</label>
            <textarea
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-teal/40 text-slate-900"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors"
            >
              Batal
            </button>
            <button type="submit" className="flex-1 py-3 rounded-2xl btn-teal font-extrabold">
              Simpan &amp; Sync Supabase
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const RoomManagementView = () => {
  const { rooms, saveRoom, toggleRoomStatus, uploadRoomImage, addToast } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const filteredRooms = rooms.filter(
    (r) =>
      r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.building.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-mint text-brand-tealDark text-[10px] font-extrabold mb-1.5">
            <Cloud className="w-3 h-3" />
            Sinkronisasi Realtime Tabel Rooms Supabase
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Manajemen Master Ruangan
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Kelola fasilitas, kapasitas, tipe ruangan ML, dan status operasional secara terpusat.
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2.5 rounded-2xl btn-teal font-bold text-xs flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Ruangan Baru</span>
        </button>
      </div>

      {/* Search */}
      <div className="p-3.5 rounded-2xl glass-input flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Cari ruangan berdasarkan nama atau gedung..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="flex-1 text-xs bg-transparent focus:outline-none text-slate-900"
        />
      </div>

      {/* Rooms Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredRooms.map((room) => (
          <div
            key={room.id}
            className="rounded-[24px] glass-card overflow-hidden flex flex-col justify-between p-3"
          >
            <div>
              <div className="relative h-40 w-full overflow-hidden rounded-2xl bg-slate-200">
                <img src={room.imageUrl} alt={room.name} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                <span
                  className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 text-[10px] font-extrabold rounded-full backdrop-blur-md ${
                    room.status === 'ACTIVE'
                      ? 'bg-emerald-500/90 text-white'
                      : room.status === 'MAINTENANCE'
                      ? 'bg-slate-600/90 text-white'
                      : 'bg-rose-600/90 text-white'
                  }`}
                >
                  {room.status}
                </span>

                <span className="absolute bottom-2.5 left-2.5 px-2.5 py-1 text-[11px] font-mono font-bold rounded-full bg-slate-900/75 backdrop-blur-md text-white flex items-center gap-1.5">
                  <Users className="w-3 h-3 text-brand-mint" />
                  Maks {room.capacity} Kursi
                </span>
              </div>

              <div className="p-3 pt-4 space-y-2">
                <h3 className="text-[15px] font-bold text-slate-900">{room.name}</h3>
                <p className="text-xs text-slate-600 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-brand-teal" />
                  {room.building} (Lantai {room.floor})
                </p>
                <p className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-brand-teal" />
                  {room.openingHour} - {room.closingHour} WIB
                </p>
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {room.facilities.map((fac) => (
                    <span
                      key={fac}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold glass-pill text-slate-700"
                    >
                      {fac}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-3 pt-2 space-y-2.5 border-t border-slate-200/70 mt-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[11px] text-slate-500 font-bold">Status:</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => toggleRoomStatus(room.id, 'ACTIVE')}
                    className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg transition-all ${
                      room.status === 'ACTIVE'
                        ? 'bg-emerald-600 text-white'
                        : 'glass-pill text-slate-600 hover:bg-white'
                    }`}
                  >
                    Aktif
                  </button>
                  <button
                    onClick={() => toggleRoomStatus(room.id, 'MAINTENANCE')}
                    className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg transition-all ${
                      room.status === 'MAINTENANCE'
                        ? 'bg-slate-600 text-white'
                        : 'glass-pill text-slate-600 hover:bg-white'
                    }`}
                  >
                    Perawatan
                  </button>
                  <button
                    onClick={() => toggleRoomStatus(room.id, 'INACTIVE')}
                    className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg transition-all ${
                      room.status === 'INACTIVE'
                        ? 'bg-rose-600 text-white'
                        : 'glass-pill text-slate-600 hover:bg-white'
                    }`}
                  >
                    Nonaktif
                  </button>
                </div>
              </div>

              <button
                onClick={() => setEditingRoom(room)}
                className="w-full py-2.5 rounded-xl glass-pill hover:bg-white text-slate-900 text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5"
              >
                <Edit className="w-3.5 h-3.5 text-brand-teal" />
                <span>Edit Spesifikasi Ruangan</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal (isolated state so typing never re-renders the rooms grid) */}
      {(isAddModalOpen || editingRoom) && (
        <RoomFormModal
          key={editingRoom ? editingRoom.id : 'new-room'}
          editingRoom={editingRoom}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingRoom(null);
          }}
          onSaveRoom={saveRoom}
          uploadRoomImage={uploadRoomImage}
          addToast={addToast}
        />
      )}
    </div>
  );
};
