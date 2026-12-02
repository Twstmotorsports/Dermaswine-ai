import { Alert, Platform } from 'react-native';

let dialogListener = null;
let toastListener = null;

export const registerDialogListener = (fn) => {
  dialogListener = fn;
  return () => {
    if (dialogListener === fn) dialogListener = null;
  };
};

export const registerToastListener = (fn) => {
  toastListener = fn;
  return () => {
    if (toastListener === fn) toastListener = null;
  };
};

export const showToast = (message) => {
  if (toastListener) {
    toastListener(String(message || ''));
  }
};

/**
 * Styled cross-platform notice modal (falls back to native Alert / web alert if host isn't mounted).
 */
export const showNotice = (title, message = '', options = {}) => {
  if (dialogListener) {
    dialogListener({
      kind: 'notice',
      title: String(title || ''),
      message: String(message || ''),
      icon: options.icon || 'information-circle-outline',
      tone: options.tone || 'ok',
      confirmText: options.confirmText || 'Got it',
    });
    return;
  }

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(message ? `${title}\n\n${message}` : String(title));
    }
    return;
  }
  Alert.alert(title, message);
};

/**
 * Styled cross-platform confirmation modal.
 */
export const confirmAction = ({
  title,
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  destructive = false,
  icon,
  onConfirm,
}) => {
  if (dialogListener) {
    dialogListener({
      kind: 'confirm',
      title: String(title || ''),
      message: String(message || ''),
      confirmText,
      cancelText,
      destructive,
      icon: icon || (destructive ? 'trash-outline' : 'shield-checkmark-outline'),
      tone: destructive ? 'bad' : 'warn',
      onConfirm,
    });
    return;
  }

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const accepted = window.confirm(
        message ? `${title}\n\n${message}` : String(title)
      );
      if (accepted) {
        void onConfirm?.();
      }
    }
    return;
  }

  Alert.alert(title, message, [
    { text: cancelText, style: 'cancel' },
    {
      text: confirmText,
      style: destructive ? 'destructive' : 'default',
      onPress: () => {
        void onConfirm?.();
      },
    },
  ]);
};

/**
 * Welcome modal shown after signing in or entering guest mode, matching the HTML prototype.
 */
export const showWelcomeModal = ({ name = 'there', onTour, onScreen } = {}) => {
  if (dialogListener) {
    dialogListener({
      kind: 'welcome',
      name,
      onTour,
      onScreen,
    });
  }
};
