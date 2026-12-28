import type { SignIn } from '@clerk/nextjs';

// Makes Clerk's <SignIn /> and <SignUp /> look like our custom auth modal.
// Every number here was measured against the old custom modal in the browser
// (the comparison pages were removed). Change a value only after re-measuring.
type ClerkAppearance = NonNullable<
  React.ComponentProps<typeof SignIn>['appearance']
>;

const NAVY = '#00263b';
const ORANGE = '#ff4f02';
const BODY = '#475467';
const HEADING = "'Poppins', sans-serif";
const GAP = '23px';
const MOBILE = '@media (max-width: 639px)';

const linkText = {
  fontSize: '14px',
  lineHeight: '20px',
  fontWeight: 600,
  color: NAVY,
  textDecoration: 'underline'
} as const;

const blockButton = {
  minHeight: '57.3px',
  height: '57.3px',
  borderRadius: '1rem',
  border: '1px solid #d1d5db',
  boxShadow: 'none',
  background: '#fff',
  '&:hover, &:focus': { background: '#f9fafb' }
} as const;

const primaryButton = {
  background: ORANGE,
  '&::after': { display: 'none' },
  '&:hover, &:focus, &:active': { background: '#e04400' },
  fontFamily: HEADING,
  fontWeight: 700,
  textTransform: 'uppercase',
  borderRadius: '1rem',
  padding: '16px 0',
  lineHeight: '24px',
  // The form already leaves 23px; ours leaves 40px above the button.
  marginTop: '17px',
  boxShadow: '0 4px 12px rgba(255,79,2,0.3)'
} as const;

export const clerkAppearance: ClerkAppearance = {
  // Clerk hides optional fields by default, so First / Last name need this.
  options: { socialButtonsVariant: 'blockButton', showOptionalFields: true },
  variables: {
    colorPrimary: ORANGE,
    colorForeground: NAVY,
    colorMutedForeground: BODY,
    colorInputForeground: NAVY,
    fontFamily: "'Source Sans 3', sans-serif",
    fontSize: '1rem',
    borderRadius: '0.75rem'
  },
  elements: {
    rootBox: { width: '100%', maxWidth: '480px' },
    cardBox: {
      width: '100%',
      // Clerk caps the card at 420px; the root box above sets our limit.
      maxWidth: 'none',
      background: '#fff',
      borderRadius: 0,
      boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
      border: '1px solid #f3f4f6',
      // Screens with a footer line ("Don't have an account?") get their bottom
      // space from that line instead of from the card.
      '&:has(.cl-footerAction) .cl-card': { paddingBottom: 0 },
      // With "Forgot password?" above the button, ours leaves 24px, not 40px.
      '&:has(.cl-formFieldAction) .cl-formButtonPrimary': { marginTop: '1px' },
      // Resetting a password only needs the email code, so hide Google. The whole
      // block goes, or its empty wrapper leaves a gap above "Back to log in".
      '&.cl-signIn-forgotPasswordMethods .cl-alternativeMethods': {
        display: 'none'
      },
      // That frees Clerk's "OR" line, the only other text slot on this screen.
      // It holds our intro instead (see localization), 12px under the title.
      '&.cl-signIn-forgotPasswordMethods .cl-dividerRow': {
        order: -1,
        marginTop: '-11px'
      },
      '&.cl-signIn-forgotPasswordMethods .cl-dividerText': {
        margin: 0,
        fontFamily: 'inherit',
        fontWeight: 400,
        fontSize: '16px',
        lineHeight: '26px',
        letterSpacing: 'normal',
        textTransform: 'none',
        textAlign: 'center',
        color: BODY
      },
      // "Send a code to my email" is this screen's primary action, so it's orange.
      // The label is long, so it runs at 14px instead of the usual 16px.
      '&.cl-signIn-forgotPasswordMethods .cl-alternativeMethodsBlockButton': {
        ...primaryButton,
        marginTop: 0,
        minHeight: '56px',
        height: '56px',
        border: 'none',
        fontSize: '14px',
        color: '#fff'
      },
      // With the footer line hidden, the card leaves the same bottom space as
      // sign-in. 8px extra because Clerk pulls the footer up by that much.
      '&.cl-signIn-forgotPasswordMethods .cl-card': {
        paddingBottom: '88.7px !important',
        [MOBILE]: { paddingBottom: '56.7px !important' }
      },
      // Hide "Don't have any of these? Get help" on this screen only.
      '&.cl-signIn-forgotPasswordMethods .cl-footerAction__havingTrouble': {
        display: 'none'
      },
      // Clerk's dotted orange band behind the badge is decoration only.
      '&.cl-signIn-forgotPasswordMethods .cl-footerItem > div:first-child': {
        display: 'none'
      }
    },
    // Ours: px-6 pt-80 pb-48 on phones, px-10 py-80 from 640px up.
    card: {
      padding: '81px 41px 80.7px',
      boxShadow: 'none',
      borderRadius: 0,
      gap: GAP,
      [MOBILE]: { padding: '81px 25px 48.7px' }
    },
    main: {
      gap: GAP,
      // The password and new-password steps put this line inside main, so the
      // gap would add to the line's own 23px top space.
      '& .cl-footerAction': { marginTop: `-${GAP}` }
    },
    form: { gap: GAP, '& > div': { gap: GAP } },
    header: { gap: '12px' },
    headerTitle: {
      fontFamily: HEADING,
      fontWeight: 700,
      fontSize: '24px',
      lineHeight: '30px',
      letterSpacing: '-0.01em'
    },
    // Empty on sign-in/up (we drop Clerk's tagline); later steps have text.
    headerSubtitle: {
      fontSize: '16px',
      lineHeight: '26px',
      color: BODY,
      // Clerk leaves 4px under the title; ours leaves 12px.
      marginTop: '8px',
      '&:empty': { display: 'none' }
    },
    // The address sits 4px under the title by default; ours leaves 12px.
    identityPreview: { marginTop: '8px' },
    identityPreviewText: { fontSize: '14px', color: BODY },
    identityPreviewEditButton: { color: ORANGE },

    formFieldInput: {
      height: '49.3px',
      minHeight: '49.3px',
      boxSizing: 'border-box',
      borderRadius: '8px',
      border: '1px solid #d1d5db',
      boxShadow: 'none',
      outline: 'none',
      padding: '12px 16px',
      fontSize: '16px',
      lineHeight: '24px',
      color: NAVY,
      '&::placeholder': { color: '#9ca3af' },
      '&:focus': { borderColor: ORANGE, boxShadow: `0 0 0 1px ${ORANGE}` }
    },
    // First and last name sit side by side, like ours. Clerk lets them wrap
    // onto two lines because each field starts at its content width.
    formFieldRow: { margin: 0, flexWrap: 'nowrap' },
    formFieldRow__name: { gap: '16px' },
    formField__firstName: { flex: '1 1 0', minWidth: 0 },
    formField__lastName: { flex: '1 1 0', minWidth: 0 },
    // Fields with a placeholder hide their label (kept for screen readers).
    // The new-password screen has no placeholders, so its labels stay visible.
    // The inner wrapper already spaces label and input by 8px. A gap here would
    // add 8px more after an empty trailing element.
    formField: {
      gap: 0,
      '&:has(input[placeholder]:not([placeholder=""])) .cl-formFieldLabel': {
        position: 'absolute',
        width: '1px',
        height: '1px',
        overflow: 'hidden',
        clip: 'rect(0 0 0 0)',
        whiteSpace: 'nowrap'
      },
      // Password step: "Forgot password?" sits right-aligned under the field.
      // The visually hidden label leaves an empty row; cancel the 8px gap it adds.
      '&:has(input[placeholder]:not([placeholder=""])) .cl-formFieldLabelRow:not(:has(.cl-formFieldAction))':
        { marginBottom: '-8px' },
      // The label row (with "Forgot password?") is the first child of the
      // field's inner wrapper; flip it so the link sits under the input.
      '&:has(.cl-formFieldAction) > div:first-of-type': {
        flexDirection: 'column-reverse'
      },
      '&:has(.cl-formFieldAction) .cl-formFieldLabelRow': {
        justifyContent: 'flex-end'
      }
    },
    formFieldLabel: { fontSize: '14px', fontWeight: 600, color: NAVY },
    formFieldLabelRow: { alignItems: 'center' },
    formFieldAction: {
      ...linkText,
      minHeight: '44px',
      display: 'flex',
      alignItems: 'center'
    },
    // Sign out of other devices is always on for us, so the box is not shown.
    formFieldRow__signOutOfOtherSessions: { display: 'none' },

    otpCodeField: { width: '100%' },
    otpCodeFieldInputContainer: { width: '100%' },
    otpCodeFieldInputs: {
      width: '100%',
      justifyContent: 'space-between',
      gap: '8px'
    },
    otpCodeFieldInput: {
      height: '56px !important',
      minHeight: '56px !important',
      width: '100%',
      maxWidth: '56px',
      borderRadius: '8px',
      border: '1px solid #d1d5db',
      boxShadow: 'none',
      fontFamily: HEADING,
      fontSize: '24px',
      fontWeight: 700,
      color: NAVY,
      '&:focus': { borderColor: ORANGE, boxShadow: `0 0 0 1px ${ORANGE}` }
    },
    formResendCodeLink: {
      fontSize: '14px',
      lineHeight: '20px',
      color: BODY,
      justifyContent: 'center'
    },

    footer: { background: '#fff', backgroundImage: 'none' },
    footerAction: {
      background: '#fff',
      padding: '23px 0 80.7px !important',
      margin: 0,
      justifyContent: 'center',
      textAlign: 'center',
      [MOBILE]: { padding: '23px 0 48.7px !important' }
    },
    footerActionText: {
      fontSize: '14px',
      lineHeight: '20px',
      color: BODY,
      opacity: 1
    },
    footerActionLink: {
      ...linkText,
      marginLeft: '4px',
      // No text before the link: keep it centered.
      '&:first-child': { marginLeft: 0 }
    },
    backLink: { ...linkText, justifyContent: 'center', width: '100%' },

    // Errors: ours is plain small orange text, not a red box.
    alert: {
      background: 'none',
      border: 'none',
      boxShadow: 'none',
      padding: 0
    },
    alertIcon: { display: 'none' },
    alertText: { fontSize: '14px', lineHeight: '20px', color: ORANGE },
    formFieldErrorText: { fontSize: '14px', lineHeight: '20px', color: ORANGE },
    buttonArrowIcon: { display: 'none' },
    dividerLine: { display: 'none' },
    dividerRow: { justifyContent: 'center' },
    dividerText: {
      fontFamily: HEADING,
      fontWeight: 700,
      fontSize: '14px',
      lineHeight: '20px',
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color: NAVY,
      opacity: 1
    },
    socialButtonsBlockButton: blockButton,
    socialButtonsBlockButtonText: {
      fontFamily: HEADING,
      fontWeight: 700,
      fontSize: '1rem',
      color: NAVY
    },
    // "Use another method" screen: same look as the Google button above it.
    alternativeMethods: { gap: '12px' },
    alternativeMethodsBlockButton: {
      ...blockButton,
      fontFamily: HEADING,
      fontWeight: 700,
      fontSize: '14px',
      color: NAVY
    },
    formButtonPrimary: primaryButton
  }
};
