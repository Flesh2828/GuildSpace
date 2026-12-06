import { NextRequest, NextResponse } from 'next/server';

interface NotifyPayload {
  channel?: 'DISCORD' | string;
  webhookUrl?: string;
  targetGroup: string;
  eventType: string;
  title: string;
  message: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as NotifyPayload;
    const webhookUrl = (body.webhookUrl || '').trim();
    const targetGroup = (body.targetGroup || '#pengumuman-ruang-guildspace').trim();
    const title = (body.title || 'Notifikasi GuildSpace').trim();
    const message = (body.message || '').trim();

    if (!message) {
      return NextResponse.json(
        { success: false, error: 'Pesan notifikasi tidak boleh kosong.' },
        { status: 400 }
      );
    }

    const formattedPreview = `[Discord Embed -> ${targetGroup}] **${title}**\n${message}`;

    const isDemoUrl =
      !webhookUrl ||
      webhookUrl.includes('sandbox-demo') ||
      webhookUrl.includes('demo-gateway') ||
      webhookUrl.includes('example.com');

    if (isDemoUrl) {
      return NextResponse.json({
        success: true,
        status: 'SIMULATED',
        channel: 'DISCORD',
        recipient: targetGroup,
        payloadPreview: formattedPreview,
        note: 'Terkirim dalam mode SIMULASI (ganti Discord Webhook URL demo dengan URL webhook server Discord asli untuk pengiriman live).',
      });
    }

    const isDiscordUrl = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(
      webhookUrl
    );
    if (!isDiscordUrl) {
      return NextResponse.json({
        success: false,
        status: 'FAILED',
        channel: 'DISCORD',
        recipient: targetGroup,
        payloadPreview: formattedPreview,
        note: 'URL Discord Webhook tidak valid. Harus diawali https://discord.com/api/webhooks/...',
      });
    }

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'GuildSpace Campus Bot',
          embeds: [
            {
              title,
              description: message,
              color: 0x0d9488,
              footer: { text: `GuildSpace • ${body.eventType || 'NOTIFICATION'}` },
              timestamp: new Date().toISOString(),
            },
          ],
        }),
      });

      if (res.ok) {
        return NextResponse.json({
          success: true,
          status: 'SENT',
          channel: 'DISCORD',
          recipient: targetGroup,
          payloadPreview: formattedPreview,
          note: 'Berhasil terkirim LIVE ke channel Discord.',
        });
      }

      const errText = await res.text().catch(() => '');
      return NextResponse.json({
        success: false,
        status: 'FAILED',
        channel: 'DISCORD',
        recipient: targetGroup,
        payloadPreview: formattedPreview,
        note: `Discord menolak webhook (HTTP ${res.status})${errText ? `: ${errText.slice(0, 140)}` : ''}`,
      });
    } catch (err) {
      return NextResponse.json({
        success: false,
        status: 'FAILED',
        channel: 'DISCORD',
        recipient: targetGroup,
        payloadPreview: formattedPreview,
        note:
          err instanceof Error
            ? `Gagal menghubungi Discord: ${err.message}`
            : 'Gagal menghubungi Discord Webhook.',
      });
    }
  } catch {
    return NextResponse.json(
      { success: false, status: 'FAILED', error: 'Gagal mengirim notifikasi Discord.' },
      { status: 500 }
    );
  }
}
