# QZero - Sistema de Gestão de Filas e Agendamentos

## Overview
QZero is a production-ready React + Vite application designed for enterprise queue and appointment management. Its primary purpose is to enhance customer experience and operational efficiency through real-time tracking, analytics, and scalable management tools. The system supports both customer and business accounts, features an integrated Stripe subscription flow, and is prepared for Android/iOS deployment via Capacitor. QZero aims to be a leading solution for businesses optimizing customer flow and service delivery.

## User Preferences
- Ask before making major changes.
- I prefer detailed explanations.
- Do not make changes to the folder `Z`.
- Do not make changes to the file `Y`.

## System Architecture
**UI/UX Decisions:** The system employs a modern, responsive, mobile-first design using Radix UI, Tailwind CSS, and Framer Motion. Key UI/UX features include a `useConfirm` hook, WCAG 2.1 AA compliant WhatsApp-style Sonner notifications with gradients, a fixed bottom navigation bar for mobile, and optimized mobile layouts with compact headers, accordion patterns, 4-column stats grids, and reduced padding.

**Technical Implementations:**
- **Backend:** Node.js + Express with security middleware, Winston logging, and PostgreSQL with Drizzle ORM.
- **Frontend:** React 18, Vite 6, Radix UI, Tailwind CSS, Framer Motion, `@tanstack/react-query`, and React Router DOM v7.
- **API Client:** Custom standalone client (`src/api/base44Client.js`).
- **Authentication:** Production-ready 2FA system utilizing bcrypt, JWT (HTTP-only cookies), and email-based 6-digit codes. Supports customer and business account types, including staff invitation with inherited subscription access.
- **Data Persistence:** PostgreSQL for all core data, including company profiles, tickets, queues, and appointments.
- **Payment Processing:** External B2B payment model via Stripe (web only). Mobile apps redirect to an external website for subscription purchases to comply with Apple/Google B2B guidelines.
- **Mobile App (Capacitor):** Production-ready for Android/iOS with security hardening and `@capacitor/geolocation`.
- **Internationalization (i18n):** Multi-language support for 23 languages using `react-i18next`, automatic browser detection, and `date-fns` for date localization. Dynamic UI translation is supported via Google Cloud Translation API.
- **GDPR-Compliant System:** Includes Privacy Policy, Terms of Use, and full user data deletion upon account removal.

**Feature Specifications:**
- **Customer Portal:** Business viewing with GPS filtering, virtual queues, appointments, real-time tracking, history, geolocation, and reviews.
- **Business Portal (Paid Subscription):** Dashboard, queue, service, and appointment management, analytics, and team management.
- **Enterprise Subscription Flow:** Business profile creation, Stripe Checkout integration, access control, and a 7-day free trial.
- **Push Notifications:** Implemented for iOS and Android via Firebase Cloud Messaging for queue alerts, ticket calls, appointment reminders, and confirmations, all localized.
- **Automatic Queue Calling:** Optional feature for automatic ticket calling based on queue status, completion, or timeout, configurable per queue.
- **Ticket Timeout Scheduler:** Background job to mark expired tickets as 'nao_compareceu' and trigger automatic calling for the next ticket in auto-mode queues.

## External Dependencies
- **Stripe:** Payment processing for enterprise subscriptions (web only).
- **OpenStreetMap Nominatim API:** Geocoding business addresses.
- **Google Maps Places API:** Address validation and autocomplete.
- **Google Cloud Translation API:** Automatic real-time translation of UI content, business names, descriptions, and emails.
- **Firebase Cloud Messaging:** Push notifications for iOS and Android.