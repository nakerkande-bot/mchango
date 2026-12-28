// Messages d'erreur renvoyés par l'API (en français) : leur version simple dans la langue du membre.
// L'API répond toujours en français ; c'est l'app qui traduit, pour toutes les langues, y compris en
// donnant en français une phrase plus simple que celle du serveur.
// Message inconnu de cette table : il s'affiche tel que le serveur l'a écrit.
// Swahili et lingala : à faire relire par des locutrices avant le pilote.
// ignore_for_file: lines_longer_than_80_chars

import 'l10n.dart';

/// Texte simple : français, swahili, lingala, anglais.
typedef _Says = ({String fr, String sw, String ln, String en});

const Map<String, _Says> _exact = {
  // Espèces chez le président
  "Un paiement en espèces se fait chez le président : lui seul en est le témoin.": (
    fr: "Un paiement en espèces se fait chez le président : lui seul en est le témoin.",
    sw: "Malipo ya taslimu hufanywa kwa rais: yeye peke yake ndiye shahidi.",
    ln: "Lifuti na loboko esalemaka epai ya mokambi: ye moko nde temwe.",
    en: "A cash payment is made at the president's: only the president is the witness.",
  ),
  "Seul le président marque le paiement d'un autre membre.": (
    fr: "Seul le président marque le paiement d'un autre membre.",
    sw: "Rais pekee ndiye anayeandika malipo ya mwanachama mwingine.",
    ln: "Kaka mokambi nde akomaka lifuti ya membre mosusu.",
    en: "Only the president marks another member's payment.",
  ),
  "Le président marque seulement les paiements en espèces.": (
    fr: "Le président marque seulement les paiements en espèces.",
    sw: "Rais huandika malipo ya taslimu tu.",
    ln: "Président akomaka kaka mafuti na loboko.",
    en: "The president marks only cash payments.",
  ),
  "C'est votre tour de recevoir : le membre marque lui-même son paiement.": (
    fr: "C'est votre tour de recevoir : le membre marque lui-même son paiement.",
    sw: "Ni zamu yako kupokea: mwanachama anaandika malipo yake mwenyewe.",
    ln: "Ezali tour na yo ya kozwa: membre akoma ye moko lifuti na ye.",
    en: "It is your turn to receive: the member marks their own payment.",
  ),
  "Ce membre n'est pas dans la tontine.": (
    fr: "Ce membre n'est pas dans la tontine.",
    sw: "Mwanachama huyu hayumo kwenye tontine.",
    ln: "Membre oyo azali na tontine te.",
    en: "This member is not in the tontine.",
  ),
  "Le bénéficiaire du tour ne cotise pas pour lui-même.": (
    fr: "Le bénéficiaire du tour ne cotise pas pour lui-même.",
    sw: "Mpokeaji wa zamu hajilipi mwenyewe.",
    ln: "Moto oyo azwi na tour afutaka mpo na ye moko te.",
    en: "The turn's beneficiary does not pay themselves.",
  ),
  "Ce paiement est déjà marqué.": (
    fr: "Ce paiement est déjà marqué.",
    sw: "Malipo haya tayari yameandikwa.",
    ln: "Lifuti oyo esi ekomami.",
    en: "This payment is already marked.",
  ),
  // Photo de profil
  "Ajoutez votre photo pour participer à une tontine.": (
    fr: "Ajoutez d'abord votre photo : touchez le rond en haut de l'accueil.",
    sw: "Weka picha yako kwanza: gusa duara lililo juu ya ukurasa wa mwanzo.",
    ln: "Tya naino foto na yo: finá libungutulu oyo ezali likolo ya lokasa ya liboso.",
    en: "Add your photo first: tap the circle at the top of the home screen.",
  ),
  "Ce fichier n’est pas une photo JPEG ou PNG.": (
    fr: "Ce fichier n'est pas une photo. Choisissez-en une autre.",
    sw: "Faili hii si picha. Chagua nyingine.",
    ln: "Fichier oyo ezali foto te. Pona mosusu.",
    en: "This file is not a photo. Choose another one.",
  ),
  "Photo trop lourde : 600 Ko au plus.": (
    fr: "Cette photo est trop lourde. Choisissez-en une autre.",
    sw: "Picha hii ni nzito sana. Chagua nyingine.",
    ln: "Foto oyo ezali kilo mingi. Pona mosusu.",
    en: "This photo is too heavy. Choose another one.",
  ),
  // Achats groupés
  "Vous avez déjà déclaré ce paiement : la boutique doit le confirmer.": (
    fr: "C'est déjà déclaré. La boutique doit maintenant confirmer.",
    sw: "Tayari umetangaza. Sasa duka linapaswa kuthibitisha.",
    ln: "Osilá kosakola yango. Sikoyo boutique esengeli kondima.",
    en: "Already declared. The shop must now confirm.",
  ),
  "Cet identifiant de transaction a déjà servi pour un autre paiement.": (
    fr: "Cet ID a déjà servi pour un autre paiement. Vérifiez votre SMS.",
    sw: "Namba hii imeshatumika kwa malipo mengine. Kagua SMS yako.",
    ln: "ID oyo esalelamaki mpo na lifuti mosusu. Talá SMS na yo.",
    en: "This ID was already used for another payment. Check your SMS.",
  ),
  // Connexion
  'Code invalide ou expiré.': (
    fr: 'Ce code ne marche pas. Demandez un nouveau code.',
    sw: 'Msimbo huu haufanyi kazi. Omba msimbo mpya.',
    ln: 'Kode oyo esalaka te. Senga kode ya sika.',
    en: 'This code does not work. Ask for a new code.',
  ),
  'Session expirée.': (
    fr: 'Reconnectez-vous, s\'il vous plaît.',
    sw: 'Tafadhali ingia tena.',
    ln: 'Kota lisusu, svp.',
    en: 'Please sign in again.',
  ),
  'Connexion requise.': (
    fr: 'Reconnectez-vous, s\'il vous plaît.',
    sw: 'Tafadhali ingia tena.',
    ln: 'Kota lisusu, svp.',
    en: 'Please sign in again.',
  ),
  'Aucun compte pour ce numéro. Inscrivez-vous.': (
    fr: 'Ce numéro n\'a pas encore de compte. Créez-le.',
    sw: 'Namba hii bado haina akaunti. Ifungue.',
    ln: 'Nimero oyo ezali naino na compte te. Salá yango.',
    en: 'This number has no account yet. Create one.',
  ),
  'Un compte existe déjà pour ce numéro.': (
    fr: 'Ce numéro a déjà un compte. Entrez votre PIN.',
    sw: 'Namba hii tayari ina akaunti. Weka PIN yako.',
    ln: 'Nimero oyo ezali na compte. Koma PIN na yo.',
    en: 'This number already has an account. Enter your PIN.',
  ),
  'Ce compte est bloqué. Contactez le support Mchango.': (
    fr: 'Ce compte est bloqué. Appelez l\'équipe Mchango.',
    sw: 'Akaunti hii imefungwa. Piga simu kwa timu ya Mchango.',
    ln: 'Compte oyo ekangami. Benga équipe ya Mchango.',
    en: 'This account is blocked. Call the Mchango team.',
  ),
  'Vérification du numéro expirée. Demandez un nouveau code.': (
    fr: 'Le temps est passé. Demandez un nouveau code.',
    sw: 'Muda umepita. Omba msimbo mpya.',
    ln: 'Ntango eleki. Senga kode ya sika.',
    en: 'Time is up. Ask for a new code.',
  ),
  'Vérification du numéro déjà utilisée. Demandez un nouveau code.': (
    fr: 'Ce code a déjà servi. Demandez un nouveau code.',
    sw: 'Msimbo huu umeshatumika. Omba msimbo mpya.',
    ln: 'Kode oyo esalelamaki. Senga kode ya sika.',
    en: 'This code was already used. Ask for a new code.',
  ),
  'Appareil non reconnu. Reconnectez-vous avec un code SMS.': (
    fr: 'Ce téléphone n\'est plus reconnu. Reconnectez-vous avec un code SMS.',
    sw: 'Simu hii haitambuliki tena. Ingia tena kwa msimbo wa SMS.',
    ln: 'Telefone oyo eyebani lisusu te. Kota lisusu na kode ya SMS.',
    en: 'This phone is no longer recognised. Sign in again with an SMS code.',
  ),
  'Trop de demandes de code. Réessayez dans quelques minutes.': (
    fr: 'Trop de codes demandés. Attendez quelques minutes.',
    sw: 'Umeomba misimbo mingi. Subiri dakika chache.',
    ln: 'Osengi bakode mingi. Zela miniti moke.',
    en: 'Too many codes requested. Wait a few minutes.',
  ),
  // Rejoindre une tontine
  "Code d'invitation invalide ou expiré.": (
    fr: 'Ce code ne marche pas. Vérifiez les lettres, ou demandez un nouveau code au président.',
    sw: 'Msimbo huu haufanyi kazi. Kagua herufi, au omba msimbo mpya kwa rais.',
    ln: 'Kode oyo esalaka te. Tala mikanda, to senga kode ya sika na mokambi.',
    en: 'This code does not work. Check the letters, or ask the president for a new code.',
  ),
  "Trop d'essais de code d'invitation. Réessayez dans une heure.": (
    fr: 'Trop d\'essais. Réessayez dans une heure.',
    sw: 'Majaribio mengi mno. Jaribu tena baada ya saa moja.',
    ln: 'Bomekami mingi. Meka lisusu sima ya ngonga moko.',
    en: 'Too many tries. Try again in one hour.',
  ),
  'Le groupe est complet.': (
    fr: 'Ce groupe est plein.',
    sw: 'Kikundi hiki kimejaa.',
    ln: 'Lisanga oyo etondi.',
    en: 'This group is full.',
  ),
  'Vous êtes déjà membre de ce groupe.': (
    fr: 'Vous êtes déjà dans ce groupe.',
    sw: 'Tayari uko katika kikundi hiki.',
    ln: 'Ozali kala na lisanga oyo.',
    en: 'You are already in this group.',
  ),
  'Le groupe a déjà démarré : on ne peut plus le rejoindre.': (
    fr: 'Cette tontine a déjà commencé : on ne peut plus entrer.',
    sw: 'Likelemba hii imeshaanza: huwezi kuingia tena.',
    ln: 'Likelemba oyo ebandi kala: okoki kokota lisusu te.',
    en: 'This tontine has already started: you can no longer join.',
  ),
  'Il faut accepter le règlement du groupe pour le rejoindre.': (
    fr: 'Pour entrer, acceptez d\'abord les règles du groupe.',
    sw: 'Ili uingie, kubali kwanza sheria za kikundi.',
    ln: 'Mpo na kokota, ndima liboso mibeko ya lisanga.',
    en: 'To join, first accept the group rules.',
  ),
  'Groupe introuvable.': (
    fr: 'Ce groupe n\'existe pas, ou vous n\'en faites plus partie.',
    sw: 'Kikundi hiki hakipo, au wewe si mwanachama tena.',
    ln: 'Lisanga oyo ezali te, to ozali lisusu kati na yango te.',
    en: 'This group does not exist, or you are no longer in it.',
  ),
  // Préparer et démarrer
  'Il faut au moins 2 membres pour démarrer.': (
    fr: 'Il faut au moins 2 personnes pour commencer.',
    sw: 'Inahitajika angalau watu 2 kuanza.',
    ln: 'Esengeli ata bato 2 mpo na kobanda.',
    en: 'At least 2 people are needed to start.',
  ),
  'La date de début est passée : modifiez-la avant de démarrer.': (
    fr: 'La date du premier tour est passée. Choisissez une autre date.',
    sw: 'Tarehe ya zamu ya kwanza imepita. Chagua tarehe nyingine.',
    ln: 'Mokolo ya tango ya liboso eleki. Pona mokolo mosusu.',
    en: 'The first turn date has passed. Choose another date.',
  ),
  'Seul le président peut inviter de nouveaux membres.': (
    fr: 'Seul le président peut inviter.',
    sw: 'Ni rais tu anayeweza kualika.',
    ln: 'Kaka mokambi nde akoki kobenga bato.',
    en: 'Only the president can invite.',
  ),
  // Payer et confirmer
  "Ce tour n'a pas encore commencé : le tour précédent doit d'abord être terminé.": (
    fr: "Ce tour n'a pas encore commencé. Attendez la fin du tour précédent.",
    sw: "Zamu hii haijaanza bado. Subiri zamu iliyotangulia iishe.",
    ln: "Tango oyo ebandi naino te. Zela ete oyo ya liboso esila.",
    en: "This turn has not started yet. Wait for the previous turn to finish.",
  ),
  "Seul le président gère les connexions de la tontine.": (
    fr: "Seul le président gère les connexions de la tontine.",
    sw: "Rais peke yake ndiye anayesimamia miunganisho ya tontine.",
    ln: "Kaka prezida nde atambwisaka bokangani ya tontine.",
    en: "Only the president manages the tontine's connections.",
  ),
  "Il faut un score de 75 ou plus pour se connecter à d'autres tontines.": (
    fr: "Il faut un score de 75 ou plus pour se connecter à d'autres tontines.",
    sw: "Inahitajika alama 75 au zaidi ili kuungana na tontine nyingine.",
    ln: "Esengeli bapwe 75 to koleka mpo na kokangana na batontine mosusu.",
    en: "A score of 75 or more is needed to connect to other tontines.",
  ),
  "Le score de l'autre tontine n'est plus suffisant.": (
    fr: "Le score de l'autre tontine n'est plus suffisant.",
    sw: "Alama ya tontine nyingine haitoshi tena.",
    ln: "Bapwe ya tontine mosusu ekoki lisusu te.",
    en: "The other tontine's score is no longer high enough.",
  ),
  "Tontine introuvable.": (
    fr: "Tontine introuvable.",
    sw: "Tontine haipatikani.",
    ln: "Tontine emonani te.",
    en: "Tontine not found.",
  ),
  "Connexion introuvable.": (
    fr: "Connexion introuvable.",
    sw: "Muunganisho haupatikani.",
    ln: "Bokangani emonani te.",
    en: "Connection not found.",
  ),
  "Vous présidez déjà les deux tontines.": (
    fr: "Vous présidez déjà les deux tontines.",
    sw: "Tayari wewe ni rais wa tontine zote mbili.",
    ln: "Ozali deja prezida ya batontine nyonso mibale.",
    en: "You already preside over both tontines.",
  ),
  "Cette tontine a refusé. Vous pourrez redemander après 30 jours.": (
    fr: "Cette tontine a refusé. Vous pourrez redemander après 30 jours.",
    sw: "Tontine hii imekataa. Unaweza kuomba tena baada ya siku 30.",
    ln: "Tontine oyo eboyaki. Okoki kosenga lisusu nsima ya mikolo 30.",
    en: "This tontine declined. You can ask again after 30 days.",
  ),
  "Au plus 10 demandes en attente.": (
    fr: "Au plus 10 demandes en attente.",
    sw: "Maombi 10 tu yanaweza kusubiri.",
    ln: "Bosenga 10 kaka nde ekoki kozela.",
    en: "At most 10 pending requests.",
  ),
  "Une demande existe déjà entre ces deux tontines.": (
    fr: "Une demande existe déjà entre ces deux tontines.",
    sw: "Tayari kuna ombi kati ya tontine hizi mbili.",
    ln: "Bosenga ezali deja kati ya batontine oyo mibale.",
    en: "There is already a request between these two tontines.",
  ),
  "Cette demande a déjà reçu une réponse.": (
    fr: "Cette demande a déjà reçu une réponse.",
    sw: "Ombi hili tayari limejibiwa.",
    ln: "Bosenga oyo ezwi deja eyano.",
    en: "This request has already been answered.",
  ),
  "Rendez d'abord votre tontine visible des autres présidents.": (
    fr: "Rendez d'abord votre tontine visible des autres présidents.",
    sw: "Kwanza onyesha tontine yako kwa marais wengine.",
    ln: "Liboso lakisa tontine na yo na baprezida mosusu.",
    en: "First make your tontine visible to other presidents.",
  ),
  "Les deux tontines ne sont pas connectées.": (
    fr: "Les deux tontines ne sont pas connectées.",
    sw: "Tontine hizi mbili hazijaunganishwa.",
    ln: "Batontine oyo mibale ekangami te.",
    en: "The two tontines are not connected.",
  ),
  "Proposez d'abord cette offre à votre tontine.": (
    fr: "Proposez d'abord cette offre à votre tontine.",
    sw: "Kwanza pendekeza ofa hii kwa tontine yako.",
    ln: "Liboso lakisa ofre oyo na tontine na yo.",
    en: "First suggest this offer to your own tontine.",
  ),
  "Cette offre est déjà proposée à cette tontine.": (
    fr: "Cette offre est déjà proposée à cette tontine.",
    sw: "Ofa hii tayari imependekezwa kwa tontine hii.",
    ln: "Ofre oyo elakisami deja na tontine oyo.",
    en: "This offer has already been suggested to this tontine.",
  ),
  "Proposition introuvable.": (
    fr: "Proposition introuvable.",
    sw: "Pendekezo halipatikani.",
    ln: "Likanisi emonani te.",
    en: "Suggestion not found.",
  ),
  "L'autre tontine n'a pas de place libre en ce moment.": (
    fr: "L'autre tontine n'a pas de place libre en ce moment.",
    sw: "Tontine nyingine haina nafasi kwa sasa.",
    ln: "Tontine mosusu ezali na esika te sikoyo.",
    en: "The other tontine has no free place right now.",
  ),
  "Membre introuvable.": (
    fr: "Membre introuvable.",
    sw: "Mwanachama hapatikani.",
    ln: "Moto amonani te.",
    en: "Member not found.",
  ),
  "Ce membre ne peut pas être recommandé à cette tontine.": (
    fr: "Ce membre ne peut pas être recommandé à cette tontine.",
    sw: "Mwanachama huyu hawezi kupendekezwa kwa tontine hii.",
    ln: "Moto oyo akoki te kopesama na tontine oyo.",
    en: "This member cannot be recommended to this tontine.",
  ),
  "Recommandation introuvable.": (
    fr: "Recommandation introuvable.",
    sw: "Pendekezo halipatikani.",
    ln: "Likanisi emonani te.",
    en: "Recommendation not found.",
  ),
  "Cette recommandation a déjà reçu une réponse.": (
    fr: "Cette recommandation a déjà reçu une réponse.",
    sw: "Pendekezo hili tayari limejibiwa.",
    ln: "Likanisi oyo ezwi deja eyano.",
    en: "This recommendation has already been answered.",
  ),
  'Ce tour est clos.': (
    fr: 'Ce tour est déjà fini.',
    sw: 'Zamu hii imeshaisha.',
    ln: 'Tango oyo esili kala.',
    en: 'This turn is already over.',
  ),
  'Vous avez déjà déclaré une cotisation pour ce tour.': (
    fr: 'Vous avez déjà dit « J\'ai payé » pour ce tour.',
    sw: 'Tayari umesema « Nimelipa » kwa zamu hii.',
    ln: 'Olobaki kala « Nafuti » mpo na tango oyo.',
    en: 'You already said “I paid” for this turn.',
  ),
  'Vous êtes le bénéficiaire de ce tour : vous ne cotisez pas pour vous-même.': (
    fr: 'C\'est vous qui recevez ce tour : vous ne payez pas.',
    sw: 'Ni wewe unayepokea zamu hii: hulipi.',
    ln: 'Ozali moto akozwa na tango oyo: ofutaka te.',
    en: 'You receive this turn: you do not pay.',
  ),
  'Pour un paiement en espèces, désignez un témoin du groupe.': (
    fr: 'Pour un paiement en main, choisissez une personne du groupe qui a vu.',
    sw: 'Kwa malipo ya mkononi, chagua mtu wa kikundi aliyeona.',
    ln: 'Mpo na lifuti na loboko, pona moto ya lisanga oyo amonaki.',
    en: 'For a cash payment, choose someone from the group who saw it.',
  ),
  'Cet ID de transaction a déjà été utilisé pour une autre cotisation.': (
    fr: 'Ce numéro de transaction a déjà servi. Vérifiez le SMS.',
    sw: 'Namba hii ya muamala imeshatumika. Kagua SMS.',
    ln: 'Nimero oyo ya transaction esalelamaki kala. Tala SMS.',
    en: 'This transaction number was already used. Check the SMS.',
  ),
  'Seul le bénéficiaire du tour confirme avoir reçu le paiement.': (
    fr: 'Seule la personne qui reçoit ce tour peut confirmer.',
    sw: 'Ni mtu anayepokea zamu hii tu anayeweza kuthibitisha.',
    ln: 'Kaka moto oyo azwi tango oyo nde akoki kondima.',
    en: 'Only the person receiving this turn can confirm.',
  ),
  'Vous avez déjà donné cette réponse.': (
    fr: 'C\'est déjà fait.',
    sw: 'Imeshafanyika.',
    ln: 'Esalemi kala.',
    en: 'Already done.',
  ),
  'Expliquez la contestation.': (
    fr: 'Dites en quelques mots quel est le problème.',
    sw: 'Eleza kwa maneno machache tatizo ni nini.',
    ln: 'Limbola na maloba moke mokakatano ezali nini.',
    en: 'Say in a few words what the problem is.',
  ),
  // Côté téléphone (ApiClient)
  'Pas de connexion. Vérifiez le réseau et réessayez.': (
    fr: 'Pas d\'internet. Vérifiez le réseau, puis réessayez.',
    sw: 'Hakuna intaneti. Kagua mtandao, kisha jaribu tena.',
    ln: 'Internet ezali te. Tala réseau, sima meka lisusu.',
    en: 'No internet. Check the network, then try again.',
  ),
  'Une erreur est survenue. Réessayez.': (
    fr: 'Ça n\'a pas marché. Réessayez.',
    sw: 'Haikufanikiwa. Jaribu tena.',
    ln: 'Esalemi te. Meka lisusu.',
    en: 'That did not work. Try again.',
  ),
  // Relance, départ, compensation
  "La tontine n'est pas terminée : elle ne peut pas encore être relancée.": (
    fr: "La tontine n'est pas encore terminée.",
    sw: 'Likelemba bado haijaisha.',
    ln: 'Likelemba esili naino te.',
    en: 'The group is not finished yet.',
  ),
  'Cette tontine a déjà été relancée.': (
    fr: 'Cette tontine a déjà un nouveau cycle.',
    sw: 'Likelemba hii tayari ina mzunguko mpya.',
    ln: 'Likelemba oyo ezali na cycle ya sika.',
    en: 'This group already has a new cycle.',
  ),
  'Il faut au moins 2 membres pour relancer.': (
    fr: 'Il faut être au moins 2.',
    sw: 'Mnahitaji kuwa angalau 2.',
    ln: 'Esengeli bozala soki moke 2.',
    en: 'You need at least 2 people.',
  ),
  'Seul le président peut supprimer la tontine.': (
    fr: 'Seul le président peut supprimer la tontine.',
    sw: 'Rais pekee ndiye anaweza kufuta likelemba.',
    ln: 'Kaka président nde akoki kolongola likelemba.',
    en: 'Only the president can delete the group.',
  ),
  'Des paiements sont déjà déclarés : cette tontine ne peut plus être supprimée.': (
    fr: "Quelqu'un a déjà payé : on ne peut plus supprimer cette tontine.",
    sw: 'Mtu tayari amelipa: likelemba hii haiwezi kufutwa tena.',
    ln: 'Moto moko asili kofuta: likelemba oyo ekoki kolongolama lisusu te.',
    en: 'Someone has already paid: this group can no longer be deleted.',
  ),
  "Tontine suspendue par l'équipe Mchango : elle ne peut pas être supprimée.": (
    fr: "L'équipe Mchango a suspendu cette tontine : on ne peut pas la supprimer.",
    sw: 'Timu ya Mchango imesimamisha likelemba hii: haiwezi kufutwa.',
    ln: 'Ekipe ya Mchango etelemisi likelemba oyo: ekoki kolongolama te.',
    en: 'The Mchango team suspended this group: it cannot be deleted.',
  ),
  'Tontine terminée : son historique sert de preuve, elle ne peut pas être supprimée.': (
    fr: 'Cette tontine est terminée. On la garde comme preuve.',
    sw: 'Likelemba hii imeisha. Inahifadhiwa kama ushahidi.',
    ln: 'Likelemba oyo esili. Tobombi yango lokola elembeteli.',
    en: 'This group is finished. It is kept as proof.',
  ),
  'La tontine a démarré : on ne peut plus la quitter.': (
    fr: 'La tontine a commencé : on ne peut plus la quitter.',
    sw: 'Likelemba imeanza: huwezi kuondoka tena.',
    ln: 'Likelemba ebandi: okoki kolongwa lisusu te.',
    en: 'The group has started: you can no longer leave.',
  ),
  'Précisez la compensation convenue.': (
    fr: 'Écrivez ce que vous donnez en échange.',
    sw: 'Andika unachotoa kwa kubadilishana.',
    ln: 'Koma eloko oyo opesi na esika na yango.',
    en: 'Write what you give in exchange.',
  ),
};

/// Messages qui contiennent un nombre ou une date : motif → texte simple ({n} = premier groupe capturé).
final List<(RegExp, _Says)> _patterns = [
  (
    RegExp(r"^PIN incorrect\. Il vous reste (\d+) essai"),
    (
      fr: 'PIN faux. Encore {n} essai(s) possible(s).',
      sw: 'PIN si sahihi. Majaribio {n} yamebaki.',
      ln: 'PIN ezali mabe. Bomeki {n} etikali.',
      en: 'Wrong PIN. {n} tries left.',
    ),
  ),
  (
    // La date ISO du serveur ne dit rien à personne : on ne la montre pas
    RegExp(r"^PIN bloqué"),
    (
      fr: 'Trop de PIN faux. Attendez quelques minutes, puis réessayez.',
      sw: 'PIN zisizo sahihi ni nyingi. Subiri dakika chache, kisha jaribu tena.',
      ln: 'Ba PIN ya mabe mingi. Zela miniti moke, sima meka lisusu.',
      en: 'Too many wrong PINs. Wait a few minutes, then try again.',
    ),
  ),
];

/// Le message du serveur, dans la langue du membre et en mots simples (sinon tel quel).
String serverMessage(String message) {
  final lang = Lang.instance.current;
  String pick(_Says s) => switch (lang) {
    AppLanguage.fr => s.fr,
    AppLanguage.sw => s.sw,
    AppLanguage.ln => s.ln,
    AppLanguage.en => s.en,
  };
  final exact = _exact[message.trim()];
  if (exact != null) return pick(exact);
  for (final (pattern, says) in _patterns) {
    final m = pattern.firstMatch(message);
    if (m != null) return pick(says).replaceAll('{n}', m.groupCount > 0 ? (m[1] ?? '') : '');
  }
  return message;
}
