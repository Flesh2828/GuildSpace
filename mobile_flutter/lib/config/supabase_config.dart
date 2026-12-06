class SupabaseConfig {
  static const String url = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://wmtdckxqsgjmuwvikleb.supabase.co',
  );

  static const String anonKey = String.fromEnvironment(
    'SUPABASE_ANON_KEY',
    defaultValue: 'sb_publishable_FCcuplxhCrtuXSmmcygaQw_FZtbTOjn',
  );

  static const String oauthRedirectUrl = 'com.guildspace.app://login-callback';
  static const int desktopCallbackPort = 43823;
  static const String desktopCallbackPath = '/auth-callback';

  /// URL produksi Web Vercel sebagai endpoint `/api/ai/smart-booking` (Google Gemini API)
  static const String aiWebBaseUrl = String.fromEnvironment(
    'AI_WEB_BASE_URL',
    defaultValue: 'https://guild-space-nu.vercel.app',
  );
}
