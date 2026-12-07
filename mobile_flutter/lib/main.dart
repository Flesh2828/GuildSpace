import 'dart:async';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'config/supabase_config.dart';
import 'models/user_model.dart';
import 'services/supabase_service.dart';
import 'theme/app_theme.dart';
import 'utils/date_formatter.dart';
import 'screens/login_screen.dart';
import 'screens/identity_verification_screen.dart';
import 'screens/main_navigation_screen.dart';
import 'screens/booking_form_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Inisialisasi locale formatting agar tidak terjadi LocaleDataException
  await DateFormatterIndo.ensureInitialized();

  // Inisialisasi Supabase Client dengan PKCE flow untuk Google OAuth & deep link callback
  await Supabase.initialize(
    url: SupabaseConfig.url,
    publishableKey: SupabaseConfig.anonKey,
    authOptions: const FlutterAuthClientOptions(
      authFlowType: AuthFlowType.pkce,
    ),
  );

  runApp(const GuildSpaceApp());
}

class GuildSpaceApp extends StatelessWidget {
  const GuildSpaceApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'GuildSpace',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.darkTheme,
      home: const AuthGate(),
      routes: {
        '/login': (context) => const LoginScreen(),
        '/main': (context) => const MainNavigationScreen(),
        '/booking': (context) => const BookingFormScreen(),
      },
    );
  }
}

/// AuthGate mendengarkan sesi Supabase Auth + deep link callback secara real-time
class AuthGate extends StatefulWidget {
  const AuthGate({super.key});

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  StreamSubscription<AuthState>? _authSub;
  StreamSubscription<UserModel>? _userSub;
  bool _isResolving = true;
  bool _isSignedIn = false;
  bool _signedInDuringThisRun = false;
  UserModel? _activeUser;

  @override
  void initState() {
    super.initState();
    _bootstrapSession();

    _userSub = SupabaseService.userStream.listen((updated) {
      if (mounted && updated.id.isNotEmpty) {
        setState(() {
          _activeUser = updated;
          _isSignedIn = true;
        });
      }
    });

    _authSub = Supabase.instance.client.auth.onAuthStateChange.listen((data) {
      final event = data.event;
      final session = data.session;

      if (event == AuthChangeEvent.signedOut || session == null) {
        _signedInDuringThisRun = false;
        if (mounted) {
          setState(() {
            _isSignedIn = false;
            _activeUser = null;
            _isResolving = false;
          });
        }
        return;
      }

      if (event == AuthChangeEvent.signedIn) {
        _signedInDuringThisRun = true;
        _resolveProfile(fromColdStart: false);
        return;
      }

      if (event == AuthChangeEvent.tokenRefreshed ||
          event == AuthChangeEvent.userUpdated) {
        _resolveProfile(fromColdStart: false);
        return;
      }

      if (event == AuthChangeEvent.initialSession) {
        _resolveProfile(fromColdStart: true);
      }
    });
  }

  Future<void> _bootstrapSession() async {
    final session = Supabase.instance.client.auth.currentSession;
    if (session == null) {
      if (mounted) {
        setState(() {
          _isSignedIn = false;
          _activeUser = null;
          _isResolving = false;
        });
      }
      return;
    }
    await _resolveProfile(fromColdStart: true);
  }

  Future<void> _resolveProfile({bool fromColdStart = false}) async {
    if (mounted) {
      setState(() => _isResolving = true);
    }
    final profile = await SupabaseService.syncCurrentUserFromSession();

    // Saat aplikasi baru dibuka (cold start), jika akun belum terverifikasi dan
    // masih berstatus UNVERIFIED, kembalikan ke layar Login Google (GCP) terlebih dahulu.
    if (fromColdStart &&
        !_signedInDuringThisRun &&
        profile != null &&
        !profile.isIdentityVerified &&
        profile.verificationStatus == 'UNVERIFIED') {
      await SupabaseService.signOut();
      if (mounted) {
        setState(() {
          _activeUser = null;
          _isSignedIn = false;
          _isResolving = false;
        });
      }
      return;
    }

    if (mounted) {
      setState(() {
        _activeUser = profile;
        _isSignedIn = profile != null;
        _isResolving = false;
      });
    }
  }

  @override
  void dispose() {
    _authSub?.cancel();
    _userSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_isResolving) {
      return const Scaffold(
        backgroundColor: AppColors.canvasMeshStart,
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              CircularProgressIndicator(color: AppColors.brandTeal),
              SizedBox(height: 16),
              Text(
                'Menyelaraskan sesi Google & profil...',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
      );
    }

    if (!_isSignedIn || _activeUser == null) {
      return const LoginScreen();
    }
    if (!_activeUser!.isIdentityVerified) {
      return IdentityVerificationScreen(
        user: _activeUser!,
        onRefreshRequested: _resolveProfile,
      );
    }
    return const MainNavigationScreen();
  }
}

/// Compatibility alias
typedef RoomBookApp = GuildSpaceApp;
