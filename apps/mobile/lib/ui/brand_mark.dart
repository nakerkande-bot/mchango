import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../l10n/l10n.dart';
import 'theme.dart';

/// Illustration de la marque (`assets/illustrations/<name>.svg`).
class Illustration extends StatelessWidget {
  const Illustration(this.name, {super.key, this.height, this.semanticLabel});

  final String name;
  final double? height;
  final String? semanticLabel;

  @override
  // Fond blanc, comme les écrans où le dessin est posé
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(20),
    child: SvgPicture.asset(
      'assets/illustrations/$name.svg',
      height: height,
      fit: BoxFit.contain,
      semanticsLabel: semanticLabel,
    ),
  );
}

/// Logo + nom.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 40});

  final double size;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      SvgPicture.asset('assets/illustrations/logo.svg', height: size, semanticsLabel: 'Mchango'),
      SizedBox(width: size * 0.3),
      Text(
        t('Mchango'),
        style: TextStyle(
          fontSize: size * 0.62,
          fontWeight: FontWeight.w800,
          letterSpacing: -0.5,
          color: Brand.green,
        ),
      ),
    ],
  );
}

/// Signature affichée sur les écrans et les reçus, jamais dans les SMS
/// (chaque caractère en plus peut faire facturer un SMS de plus).
const publisher = 'Mchango';

/// Signature « Mchango », discrète, en bas des écrans qui n'affichent pas déjà le logo.
class PublisherSignature extends StatelessWidget {
  const PublisherSignature({super.key});

  @override
  Widget build(BuildContext context) => Text(
    publisher,
    key: const Key('publisher'),
    textAlign: TextAlign.center,
    style: TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w600,
      letterSpacing: 0.4,
      color: Brand.ink.withValues(alpha: 0.5),
    ),
  );
}
