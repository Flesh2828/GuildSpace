import 'package:supabase_flutter/supabase_flutter.dart';

/// Web implementation: redirects back to the active Flutter Web origin (e.g. http://localhost:<port>)
Future<bool> signInWithGooglePlatform(SupabaseClient client) async {
  return await client.auth.signInWithOAuth(
    OAuthProvider.google,
    redirectTo: Uri.base.origin,
    authScreenLaunchMode: LaunchMode.platformDefault,
    queryParams: const {
      'access_type': 'offline',
      'prompt': 'select_account',
    },
  );
}
