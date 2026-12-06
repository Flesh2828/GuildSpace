import 'dart:async';
import 'dart:io';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/supabase_config.dart';

HttpServer? _activeCallbackServer;

Future<void> _closeActiveCallbackServer() async {
  final server = _activeCallbackServer;
  _activeCallbackServer = null;
  if (server != null) {
    try {
      await server.close(force: true);
    } catch (_) {}
  }
}

String _buildCallbackHtml({
  required String title,
  required String message,
  required bool isError,
}) {
  final accent = isError ? '#DC2626' : '#0D9488';
  final bg = isError ? '#FEF2F2' : '#F0FDFA';
  return '''<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>$title - GuildSpace</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: $bg; color: #0F172A; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #FFFFFF; border-radius: 20px; padding: 32px; max-width: 440px; width: 100%; box-shadow: 0 20px 45px rgba(15, 23, 42, 0.1); text-align: center; border-top: 5px solid $accent; }
    h1 { font-size: 20px; margin: 0 0 10px; color: $accent; }
    p { font-size: 14px; line-height: 1.6; color: #475569; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>$title</h1>
    <p>$message</p>
  </div>
</body>
</html>''';
}

/// IO implementation:
/// - Android / iOS: deep link callback `com.guildspace.app://login-callback`
/// - Windows / macOS / Linux: loopback HTTP server `http://localhost:<port>/auth-callback`
Future<bool> signInWithGooglePlatform(SupabaseClient client) async {
  if (Platform.isAndroid || Platform.isIOS) {
    return await client.auth.signInWithOAuth(
      OAuthProvider.google,
      redirectTo: SupabaseConfig.oauthRedirectUrl,
      authScreenLaunchMode: LaunchMode.externalApplication,
      queryParams: const {
        'access_type': 'offline',
        'prompt': 'select_account',
      },
    );
  }

  await _closeActiveCallbackServer();

  late final HttpServer server;
  try {
    server = await HttpServer.bind(
      InternetAddress.loopbackIPv4,
      SupabaseConfig.desktopCallbackPort,
    );
  } on SocketException {
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
  }
  _activeCallbackServer = server;

  final redirectUrl =
      'http://localhost:${server.port}${SupabaseConfig.desktopCallbackPath}';

  unawaited(_listenForDesktopOAuthCallback(server, client));

  final launched = await client.auth.signInWithOAuth(
    OAuthProvider.google,
    redirectTo: redirectUrl,
    authScreenLaunchMode: LaunchMode.externalApplication,
    queryParams: const {
      'access_type': 'offline',
      'prompt': 'select_account',
    },
  );

  if (!launched) {
    await _closeActiveCallbackServer();
  }

  return launched;
}

Future<void> _listenForDesktopOAuthCallback(
  HttpServer server,
  SupabaseClient client,
) async {
  try {
    await for (final request in server.timeout(const Duration(minutes: 3))) {
      if (request.uri.path == '/favicon.ico') {
        request.response.statusCode = HttpStatus.notFound;
        await request.response.close();
        continue;
      }

      if (request.uri.path != SupabaseConfig.desktopCallbackPath) {
        request.response.statusCode = HttpStatus.notFound;
        await request.response.close();
        continue;
      }

      final callbackUri = Uri.parse(
        'http://localhost:${server.port}${request.uri.toString()}',
      );
      final oauthError = callbackUri.queryParameters['error'];
      final oauthErrorDesc = callbackUri.queryParameters['error_description'];

      if (oauthError != null) {
        request.response.statusCode = HttpStatus.badRequest;
        request.response.headers.contentType = ContentType.html;
        request.response.write(
          _buildCallbackHtml(
            title: 'Login Google Gagal',
            message: oauthErrorDesc ??
                'Autentikasi dibatalkan atau ditolak ($oauthError). Silakan kembali ke aplikasi GuildSpace.',
            isError: true,
          ),
        );
        await request.response.close();
        break;
      }

      try {
        await client.auth.getSessionFromUrl(callbackUri);
        request.response.statusCode = HttpStatus.ok;
        request.response.headers.contentType = ContentType.html;
        request.response.write(
          _buildCallbackHtml(
            title: 'Login Google Berhasil!',
            message:
                'Sesi Anda telah diverifikasi oleh Supabase. Anda dapat menutup tab browser ini dan kembali ke aplikasi GuildSpace.',
            isError: false,
          ),
        );
        await request.response.close();
        break;
      } catch (e) {
        request.response.statusCode = HttpStatus.internalServerError;
        request.response.headers.contentType = ContentType.html;
        request.response.write(
          _buildCallbackHtml(
            title: 'Gagal Memverifikasi Sesi',
            message: 'Detail: $e. Silakan tutup tab ini dan coba login ulang.',
            isError: true,
          ),
        );
        await request.response.close();
        break;
      }
    }
  } on TimeoutException {
    // User did not complete login within 3 minutes
  } catch (_) {
    // Ignore socket close errors when superseded
  } finally {
    if (_activeCallbackServer == server) {
      await _closeActiveCallbackServer();
    }
  }
}
