import { doc } from 'firebase/firestore'
import { setDoc } from './writes'
import { db } from '../store'

export const saveProfile = (uid: string, name: string, email: string) => setDoc(doc(db, 'users', uid), { name, email }, { merge: true })
