import type { Metadata } from 'next';
import SignupForm from '@/components/SignupForm';
export const metadata:Metadata={title:'Abra sua conta · 30 dias grátis | GridStock',robots:{index:false,follow:false}};
export default function SignupPage(){return <SignupForm />;}
