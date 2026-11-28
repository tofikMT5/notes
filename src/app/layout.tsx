import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/manrope/wght.css';
import './globals.css';
import SiteShell from '@/components/SiteShell';
export const metadata:Metadata={title:{default:'Chapterly — Your syllabus, simplified.',template:'%s · Chapterly'},description:'Find your next study companion. Explore class-wise digital books, preview the syllabus and keep your study notes in one personal library.'};
export default function RootLayout({children}:{children:ReactNode}){return <html lang="en"><body><SiteShell>{children}</SiteShell></body></html>;}
