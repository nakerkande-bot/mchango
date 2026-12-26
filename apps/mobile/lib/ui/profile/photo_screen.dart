import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:image_picker/image_picker.dart';

import '../../l10n/l10n.dart';
import '../../services.dart';
import '../app_icons.dart';
import '../common.dart';
import '../theme.dart';
import 'member_avatar.dart';

/// Après l'ouverture : chaque participant ajoute sa photo avant d'arriver à l'accueil (spec/photos.md).
/// « Plus tard » laisse payer et confirmer ; le serveur refuse de créer, rejoindre ou signer sans photo.
class PhotoGate extends StatefulWidget {
  const PhotoGate({super.key, required this.child});

  final Widget child;

  @override
  State<PhotoGate> createState() => _PhotoGateState();
}

class _PhotoGateState extends State<PhotoGate> {
  bool _asked = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_asked) return;
    _asked = true;
    Services.of(context).photos.loadMine();
  }

  @override
  Widget build(BuildContext context) {
    final photos = Services.of(context).photos;
    return ListenableBuilder(
      listenable: photos,
      builder: (context, _) =>
          photos.missing && !photos.postponed ? PhotoScreen(onLater: photos.postpone) : widget.child,
    );
  }
}

typedef PickPhoto = Future<Uint8List?> Function(ImageSource source);

/// Ajouter ou changer ma photo.
class PhotoScreen extends StatefulWidget {
  const PhotoScreen({super.key, this.onLater, this.pick = _pickWithDevice});

  /// Présent à l'ouverture seulement ; sinon l'écran se ferme avec « retour ».
  final VoidCallback? onLater;
  final PickPhoto pick;

  /// 480 pixels suffisent pour un visage, et la photo reste légère (data chère).
  static Future<Uint8List?> _pickWithDevice(ImageSource source) async {
    final file = await ImagePicker().pickImage(
      source: source,
      maxWidth: 480,
      maxHeight: 480,
      imageQuality: 80,
      preferredCameraDevice: CameraDevice.front,
    );
    return file?.readAsBytes();
  }

  @override
  State<PhotoScreen> createState() => _PhotoScreenState();
}

class _PhotoScreenState extends State<PhotoScreen> {
  Uint8List? _chosen;

  Future<void> _pick(ImageSource source) async {
    final bytes = await widget.pick(source);
    if (bytes != null && mounted) setState(() => _chosen = bytes);
  }

  Future<void> _save() async {
    await Services.of(context).photos.save(_chosen!);
    // À l'ouverture, PhotoGate montre l'accueil de lui-même
    if (mounted && widget.onLater == null) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    final first = widget.onLater != null;
    final removed = switch (services.photos.removed) {
      'no_face' => t("L'équipe Mchango a retiré votre photo : on ne voit pas bien votre visage."),
      'not_you' => t("L'équipe Mchango a retiré votre photo : elle montre une autre personne."),
      'offensive' => t("L'équipe Mchango a retiré votre photo : elle n'est pas convenable."),
      _ => null,
    };
    return Scaffold(
      appBar: first ? null : AppBar(title: Text(t('Ma photo'))),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 32, 20, 24),
          children: [
            Center(
              child: _chosen == null
                  ? MemberAvatar(
                      name: services.auth.fullName ?? '',
                      photo: services.photos.mine,
                      radius: 80,
                    )
                  : CircleAvatar(key: const Key('photo_preview'), radius: 80, backgroundImage: MemoryImage(_chosen!)),
            ),
            const SizedBox(height: 24),
            if (removed != null) ...[
              Container(
                key: const Key('photo_removed'),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(color: Brand.goldLight, borderRadius: BorderRadius.circular(16)),
                child: Text(removed, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, height: 1.35)),
              ),
              const SizedBox(height: 16),
            ],
            if (first) ...[
              Text(
                t('Ajoutez votre photo'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
            ],
            Text(
              t('Montrez bien votre visage : les membres de vos tontines sauront à qui ils paient. Eux seuls verront la photo.'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 17, height: 1.4),
            ),
            const SizedBox(height: 24),
            if (_chosen != null) ...[
              BusyButton(key: const Key('save_photo'), label: t('Enregistrer ma photo'), icon: AppIcons.check, onPressed: _save),
              const SizedBox(height: 10),
            ],
            BusyButton(
              key: const Key('take_photo'),
              label: t('Prendre une photo'),
              icon: AppIcons.camera,
              outlined: _chosen != null,
              onPressed: () => _pick(ImageSource.camera),
            ),
            const SizedBox(height: 10),
            BusyButton(
              key: const Key('choose_photo'),
              label: t('Choisir une photo'),
              icon: AppIcons.images,
              outlined: true,
              onPressed: () => _pick(ImageSource.gallery),
            ),
            if (first) ...[
              const SizedBox(height: 16),
              Text(
                t('Sans photo, vous ne pouvez pas créer, rejoindre ou signer une tontine.'),
                textAlign: TextAlign.center,
                style: TextStyle(color: Brand.muted),
              ),
              TextButton(key: const Key('photo_later'), onPressed: widget.onLater, child: Text(t('Plus tard'))),
            ],
          ],
        ),
      ),
    );
  }
}
