import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';

import '../../services.dart';
import '../app_icons.dart';
import '../theme.dart';

/// Le rond d'un membre : sa photo, ou ses initiales tant qu'elle manque.
class MemberAvatar extends StatefulWidget {
  const MemberAvatar({super.key, required this.name, required this.photo, this.radius = 24, this.badge, this.badgeColor});

  final String name;

  /// Adresse donnée par l'API (null : pas de photo).
  final String? photo;
  final double radius;

  /// Petit repère en bas à droite (numéro du tour, coche…).
  final Widget? badge;
  final Color? badgeColor;

  @override
  State<MemberAvatar> createState() => _MemberAvatarState();
}

class _MemberAvatarState extends State<MemberAvatar> {
  Future<Uint8List>? _bytes;

  void _load() => _bytes = widget.photo == null ? null : Services.of(context).photos.load(widget.photo!);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _load();
  }

  @override
  void didUpdateWidget(MemberAvatar old) {
    super.didUpdateWidget(old);
    if (old.photo != widget.photo) _load();
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.radius;
    final initials = widget.name
        .trim()
        .split(RegExp(r'\s+'))
        .where((w) => w.isNotEmpty)
        .take(2)
        .map((w) => w.characters.first)
        .join()
        .toUpperCase();
    final circle = FutureBuilder<Uint8List>(
      future: _bytes,
      builder: (context, photo) => CircleAvatar(
        radius: r,
        backgroundColor: Brand.mint,
        foregroundColor: Brand.green,
        foregroundImage: photo.hasData ? MemoryImage(photo.data!) : null,
        // Image illisible : les initiales restent
        onForegroundImageError: photo.hasData ? (_, _) {} : null,
        child: initials.isEmpty
            ? const Icon(AppIcons.user)
            : Text(initials, style: TextStyle(fontWeight: FontWeight.w800, fontSize: r * 0.7)),
      ),
    );
    if (widget.badge == null) return circle;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        circle,
        Positioned(
          right: -4,
          bottom: -4,
          child: Container(
            constraints: const BoxConstraints(minWidth: 22, minHeight: 22),
            padding: const EdgeInsets.symmetric(horizontal: 4),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: widget.badgeColor ?? Brand.green,
              borderRadius: BorderRadius.circular(11),
              border: Border.all(color: Colors.white, width: 1.5),
            ),
            child: DefaultTextStyle.merge(
              style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800, height: 1.3),
              child: IconTheme(
                data: const IconThemeData(color: Colors.white, size: 14),
                child: widget.badge!,
              ),
            ),
          ),
        ),
      ],
    );
  }
}
