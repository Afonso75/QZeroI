import { toast as sonnerToast } from 'sonner';

const generateId = (message) => {
  if (typeof message === 'string') {
    return message.slice(0, 50).replace(/\s+/g, '_');
  }
  return Date.now().toString();
};

export const toast = {
  success: (message, options = {}) => {
    const id = options.id || generateId(message);
    return sonnerToast.success(message, { id, ...options });
  },
  
  error: (message, options = {}) => {
    const id = options.id || generateId(message);
    return sonnerToast.error(message, { id, ...options });
  },
  
  warning: (message, options = {}) => {
    const id = options.id || generateId(message);
    return sonnerToast.warning(message, { id, ...options });
  },
  
  info: (message, options = {}) => {
    const id = options.id || generateId(message);
    return sonnerToast.info(message, { id, ...options });
  },
  
  loading: (message, options = {}) => {
    const id = options.id || generateId(message);
    return sonnerToast.loading(message, { id, ...options });
  },
  
  dismiss: sonnerToast.dismiss,
  
  promise: sonnerToast.promise,
};

export default toast;
