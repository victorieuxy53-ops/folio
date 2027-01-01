# Folio — STANDARD à 2 000 FCFA, FOLIO PRO à 5 000 FCFA

La création des portfolios STANDARD et PRO est gratuite. STANDARD coûte 2 000 FCFA et PRO 5 000 FCFA, en paiement unique via SasPay, uniquement au moment de la publication. Les sites sont déployés automatiquement sur Vercel. L’administrateur suit toute l'activité depuis `/admin`.

**Pile technique** : Vue 3 + Vite + Tailwind 4 · Supabase (auth, base Postgres, stockage d'images) · une fonction Vercel (`api/publish.ts`).

## Mise en route

### 1. Supabase
1. Créez un projet sur [supabase.com](https://supabase.com).
2. Dans **SQL Editor**, collez et exécutez `supabase/schema.sql`.
3. Pour une base neuve, appliquez ensuite les scripts SQL suivants dans cet ordre, une fois chacun :
   1. `supabase/ambassadors.sql`
   2. `supabase/ambassadors_v2.sql`
   3. `supabase/folio_pro_activation.sql`
   4. `supabase/folio_admin_entitlements.sql`
   5. `supabase/folio_admin_primary_only.sql`
   6. `supabase/folio_pro_prepaid_creation.sql`
   7. `supabase/folio_ambassador_first_touch.sql`
   8. `supabase/folio_ambassador_financial_safety.sql`
   N’exécutez pas `schema.sql` ni l’ancien script combiné `supabase/A-COLLER-DANS-SUPABASE.sql` après cette séquence : ils rétablissent les politiques admin historiques.
   Pour une base existante, vérifiez d’abord ses tables, colonnes et l’historique des migrations : ne rejouez pas les scripts d’installation déjà présents. Sur la Production auditée, les tables et colonnes des trois prérequis `ambassadors.sql`, `ambassadors_v2.sql` et `folio_pro_activation.sql` existent déjà ; cette migration PRO initiale échoue volontairement si les tables PRO sont présentes. Les cinq scripts encore pendants sont alors, dans l’ordre, `folio_admin_entitlements.sql`, `folio_admin_primary_only.sql`, `folio_pro_prepaid_creation.sql`, `folio_ambassador_first_touch.sql` et `folio_ambassador_financial_safety.sql`.
4. Allez dans **Authentication > URL Configuration**.
   - Site URL : l'adresse de votre SaaS (ex. `https://folio.vercel.app`).
   - Redirect URLs : ajoutez `https://folio.vercel.app/**` (et `http://localhost:5173/**` pour le local).
5. Facultatif : **Authentication > Providers > Email**, mot de passe de 8 caractères minimum.
6. **E-mails** : sans SMTP personnalisé, Supabase n'envoie ses e-mails qu'aux membres de votre équipe Supabase. Vos clients ne reçoivent rien, même dans les spams. Désactivez **Confirm email** (inscription immédiate), et configurez un SMTP dans **Authentication > Emails > SMTP Settings** (ex. Brevo, gratuit : `smtp-relay.brevo.com`, port `587`) pour « Mot de passe oublié ».

### 2. Google AdSense (optionnel)
1. Les annonces sont désactivées par défaut. Après ouverture et approbation du compte, configurez `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_HOME_SLOT` et `VITE_ADSENSE_PORTFOLIO_SLOT` dans l’environnement Vercel.
2. Après vérification de l’approbation et du fichier `ads.txt`, définissez `VITE_ADSENSE_APPROVED=true`. Désactivez les annonces automatiques dans les paramètres Google AdSense, puis définissez `VITE_ADSENSE_MANUAL_ONLY=true`. Après validation des obligations de consentement et intégration d’une CMP certifiée si requise, définissez `VITE_ADSENSE_CONSENT_READY=true`. Activez ensuite `VITE_ADSENSE_ENABLED=true`. Les slots restent distincts et manuels : accueil et fin des portfolios publiés uniquement.
3. Copiez la ligne officielle fournie par Google dans `public/ads.txt` puis déployez. Le modèle est disponible dans `public/ads.txt.template`.
4. Les scripts publicitaires ne sont ajoutés qu’après acceptation. Connexion, espace privé, éditeur, formulaires, paiement, tableaux de bord, aperçus et PDF n’intègrent aucun emplacement publicitaire.
5. Pour les juridictions ou formats où Google l’exige, intégrez une plateforme de gestion du consentement certifiée Google avant d’activer les annonces. La bannière locale ne remplace pas une CMP certifiée.

### 2b. SasPay (paiement)
La publication STANDARD et PRO se règlent sur la page sécurisée de SasPay (Mobile Money ou carte). Le serveur vérifie chaque paiement auprès de SasPay avant de publier le portfolio ou d’activer PRO.
1. **Tester** : sur [app.saspay.me](https://app.saspay.me), passez en **Sandbox** (menu du compte ; compte séparé, sans KYC), créez une clé API dans **Développeur** (`sk_test_…`, scope PAYIN ou BOTH) et mettez-la dans `SASPAY_API_KEY`. En bac à sable, le dernier chiffre du numéro décide du résultat : `0` réussit (ex. `0197234560`), `1` échoue, `9` reste en attente.
2. **Encaisser pour de vrai** : sur le compte Live (KYC validé), créez une clé `sk_live_…`, remplacez `SASPAY_API_KEY` sur Vercel et redéployez. Faites un premier paiement réel.
3. Les frais suivent le réglage de votre compte SasPay (**Paramètres > Frais**). L'administration affiche le montant net que vous recevez.

### 3. Jeton Vercel (déploiement des portfolios)
Dans **Vercel > Account Settings > Tokens**, créez un jeton. Si les portfolios doivent vivre dans une équipe, renseignez aussi son ID dans `DEPLOY_TEAM_ID`.
> Le plan Hobby de Vercel est réservé à un usage non commercial : pour vendre ce service, utilisez un compte **Pro**.

### 4. Déployer le SaaS
1. Poussez ce dossier sur GitHub, puis importez-le dans Vercel (le framework Vite est détecté automatiquement).
2. Dans **Settings > Environment Variables**, ajoutez toutes les variables de `.env.example`.
3. Déployez.

### 5. Tarification
La création des portfolios et des CV PDF STANDARD est gratuite ; la publication STANDARD coûte 2 000 FCFA (paiement unique par portfolio). Un portfolio PRO peut être créé, enregistré, modifié et prévisualisé gratuitement ; sa publication coûte 5 000 FCFA (paiement unique) et comprend les fonctionnalités PRO, dont un CV téléchargeable et des références. Les paiements sont effectués via SasPay. Seul l’administrateur principal désigné dans la migration dédiée ci-dessous bénéficie de la gratuité exclusive STANDARD et PRO.

### 6. Devenir administrateur
Inscrivez-vous sur votre site, puis exécutez dans Supabase :
```sql
update public.profiles set role = 'admin' where email = 'votre@email.com';
```
Le lien **Administration** apparaît alors dans la barre du haut (rechargez la page). Si `/admin` affiche « Accès réservé », la commande a été exécutée dans un autre projet Supabase que celui de `VITE_SUPABASE_URL` sur Vercel, ou avec un autre e-mail.

L'administration montre les chiffres clés, les revenus, les visites, le parcours du visiteur au client, et tout le journal d'activité : inscriptions, portfolios créés, paiements, codes promo, mises en ligne, et chaque **échec de mise en ligne avec sa raison** (paiement refusé, erreur SasPay ou Vercel…).

**Vérification en 2 étapes** : à la première visite de l'administration, scannez le QR code avec **Google Authenticator** (ou une application équivalente), puis entrez le code à 6 chiffres. Ce code est ensuite demandé à chaque connexion : sans lui, la base refuse l'accès aux données de la plateforme, même avec le bon mot de passe.
Téléphone perdu : exécutez dans Supabase, puis scannez le nouveau QR code proposé :
```sql
delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'votre@email.com');
```

### 7. Privilèges gratuits réservés à l’administrateur principal
Après `schema.sql` et `folio_pro_activation.sql`, appliquez manuellement `supabase/folio_admin_entitlements.sql`, puis `supabase/folio_admin_primary_only.sql`. La première migration ne crée aucun compte ni rôle et ne modifie aucune ligne de paiement. Elle désigne l’unique profil déjà `role = 'admin'` comme administrateur principal lorsque ce profil est sans ambiguïté. Si plusieurs profils ont déjà le rôle admin, elle s’arrête sans appliquer les changements : identifiez le compte exact dans Supabase avant de désigner explicitement son UUID. La seconde migration réserve les accès RLS globaux et les statistiques Folio à ce compte principal ; les endpoints ambassadeurs conservent leur contrôle admin avec MFA. Les administrateurs futurs ne sont pas désignés automatiquement.

Les privilèges serveur exigent toujours le rôle `admin`, la désignation `is_primary_admin` et une session MFA Supabase de niveau `aal2`. Seul ce compte peut créer sans limite des portfolios STANDARD/PRO, gérer les portfolios des profils Supabase existants et utiliser PRO sans paiement. Le destinataire conserve son propre compte et ses droits ordinaires ; les CV restent rattachés au propriétaire du portfolio. Pour les autres comptes, la publication STANDARD coûte 2 000 FCFA et la publication PRO coûte 5 000 FCFA via SasPay. L’exception admin ne crée ni paiement ni statut PRO pour les clients.

Pour autoriser la création PRO avant paiement, appliquez ensuite manuellement `supabase/folio_pro_prepaid_creation.sql`. Elle permet aux utilisateurs authentifiés de lire et modifier uniquement leurs propres portfolios PRO ; l’API continue d’exiger un accès PRO payé (ou le compte administrateur principal vérifié) pour rendre un portfolio public. `folio_ambassador_first_touch.sql` verrouille l’attribution au premier clic serveur ; `folio_ambassador_financial_safety.sql` sérialise les retraits et limite les clics abusifs. Ces migrations locales n’ont pas été exécutées sur votre projet Supabase.

## Développement local
```bash
npm install
cp .env.example .env      # puis remplissez les valeurs
npm run dev               # interface seule
npx vercel dev            # interface + API de publication
npm run build             # vérification des types + build de production
```

## Organisation du code
| Dossier | Rôle |
|---|---|
| `shared/` | Modèle de données et générateur HTML des portfolios, partagés par le navigateur (aperçu en direct) et le serveur (site déployé) |
| `api/publish.ts` | Vérifie l'utilisateur et le paiement STANDARD via SasPay, puis déploie sur Vercel |
| `api/pro.ts`, `api/pro-publish.ts` | Paiement SasPay PRO, création et publication des portfolios PRO |
| `supabase/folio_admin_entitlements.sql` | Désignation unique et privilèges vérifiés de l’administrateur principal |
| `src/pages/` | Accueil, connexion, mes portfolios, éditeur, administration |
| `supabase/schema.sql` | Tables, sécurité (RLS), déclencheurs d'activité, statistiques admin, stockage |

## Sécurité
- Les clients ne peuvent modifier que le contenu et le style. Le statut de paiement, l'URL et le rôle ne sont écrits que par le serveur.
- `SUPABASE_SERVICE_ROLE_KEY` accepte les clés Supabase `sb_secret_` et les JWT `service_role` legacy ; elle reste exclusivement serveur. `lib/serverSupabase.ts` envoie la clé API dans `apikey`, ajoute un User-Agent serveur et conserve les Bearer JWT des utilisateurs. L’URL et la clé doivent appartenir au même projet. Un contrôle PowerShell lancé avec un User-Agent navigateur peut recevoir `401` avec `sb_secret_` même si la clé fonctionne correctement depuis Node/Vercel.
- La clé SasPay reste sur le serveur. Les paiements STANDARD et les activations PRO sont vérifiés auprès de SasPay (statut `SUCCESS` seulement) avant publication ou activation. Un paiement STANDARD est lié au portfolio correspondant et n’est requis qu’une fois ; PRO est une activation unique par compte.
- Les republications sont espacées d'au moins 30 secondes pour protéger le quota de déploiements Vercel.
- Tout le texte saisi est échappé et les liens dangereux (`javascript:`, etc.) sont filtrés dans les sites générés.
