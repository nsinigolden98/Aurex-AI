import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiRequest } from '@/api/client';
import { clearTokens, getRefreshToken, saveTokens } from '@/api/tokens';

export interface AuthUser { id: string; name: string; surname: string; email: string; is_staff: boolean; is_admin: boolean; is_email_verified: boolean; referral_code?: string | null; }
type AuthContextValue = { user: AuthUser|null; loading: boolean; otpEmail: string|null; login:(email:string,password:string)=>Promise<void>; signup:(name:string,surname:string,email:string,password:string,confirmPassword:string)=>Promise<void>; confirmOtp:(email:string,code:string)=>Promise<void>; resendOtp:(email:string)=>Promise<void>; logout:()=>Promise<void>; requestPasswordReset:(email:string)=>Promise<void>; resetPassword:(token:string,password:string,confirmPassword:string)=>Promise<void>; refreshUser:()=>Promise<void>; };
type MessageResponse = { message:string };
type AuthResponse = { message:string; user:AuthUser; access_token?: string|null; refresh_token?: string|null };
const AuthContext=createContext<AuthContextValue|undefined>(undefined);
export function AuthProvider({children}:{children:ReactNode}){
 const [user,setUser]=useState<AuthUser|null>(null);const [loading,setLoading]=useState(true);const [otpEmail,setOtpEmail]=useState<string|null>(null);
 const refreshUser=useCallback(async()=>{try{const data=await apiRequest<AuthUser>('/api/v1/auth/me/');setUser(data);}catch{setUser(null);}},[]);
 useEffect(()=>{let active=true;(async()=>{try{await refreshUser();}finally{if(active)setLoading(false);}})();return()=>{active=false;}},[refreshUser]);
 const login=useCallback(async(email:string,password:string)=>{const result=await apiRequest<AuthResponse>('/api/v1/auth/login/',{method:'POST',body:JSON.stringify({email:email.trim(),password})});saveTokens(result.access_token,result.refresh_token);setUser(result.user);setOtpEmail(null);},[]);
 const signup=useCallback(async(name:string,surname:string,email:string,password:string,confirmPassword:string)=>{await apiRequest<MessageResponse>('/api/v1/auth/signup/',{method:'POST',body:JSON.stringify({name:name.trim(),surname:surname.trim(),email:email.trim(),password,confirm_password:confirmPassword})});setOtpEmail(email.trim());setUser(null);},[]);
 const confirmOtp=useCallback(async(email:string,code:string)=>{const result=await apiRequest<AuthResponse>('/api/v1/auth/confirm-otp/',{method:'POST',body:JSON.stringify({email:email.trim(),code:code.trim()})});saveTokens(result.access_token,result.refresh_token);setUser(result.user);setOtpEmail(null);},[]);
 const resendOtp=useCallback(async(email:string)=>{await apiRequest<MessageResponse>('/api/v1/auth/resend-otp/',{method:'POST',body:JSON.stringify({email:email.trim()})});},[]);
 const logout=useCallback(async()=>{try{const headers=new Headers();const refresh=getRefreshToken();if(refresh)headers.set('X-Refresh-Token',refresh);await apiRequest<MessageResponse>('/api/v1/auth/logout/',{method:'POST',headers});}finally{clearTokens();setUser(null);setOtpEmail(null);}},[]);
 const requestPasswordReset=useCallback(async(email:string)=>{await apiRequest<MessageResponse>('/api/v1/auth/forgot-password/',{method:'POST',body:JSON.stringify({email:email.trim()})});},[]);
 const resetPassword=useCallback(async(token:string,password:string,confirmPassword:string)=>{await apiRequest<MessageResponse>('/api/v1/auth/reset-password/',{method:'POST',body:JSON.stringify({token,password,confirm_password:confirmPassword})});},[]);
 const value=useMemo(()=>({user,loading,otpEmail,login,signup,confirmOtp,resendOtp,logout,requestPasswordReset,resetPassword,refreshUser}),[user,loading,otpEmail,login,signup,confirmOtp,resendOtp,logout,requestPasswordReset,resetPassword,refreshUser]);
 return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){const context=useContext(AuthContext);if(!context)throw new Error('useAuth must be used inside AuthProvider');return context;}
