



import { getAuth } from 'firebase/auth';

export const createAuth = (app) => getAuth(app);

export default createAuth;
