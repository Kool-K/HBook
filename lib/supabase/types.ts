export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type FollowupType =
  | 'general'
  | 'medicine'
  | 'local_application'
  | 'crushed_tablets'
  | 'other'

export type AppointmentStatus =
  | 'scheduled'
  | 'contacted'
  | 'completed'
  | 'rescheduled'
  | 'cancelled'

export type DoctorProfile = {
  id: string
  full_name: string | null
  clinic_name: string | null
  phone: string | null
  created_at: string
  updated_at: string
}

export type Patient = {
  id: string
  doctor_id: string
  full_name: string
  phone: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export type Appointment = {
  id: string
  patient_id: string
  doctor_id: string
  followup_number: number
  followup_type: FollowupType
  appointment_date: string
  appointment_time: string | null
  reminder_days: number
  reminder_date: string
  notes: string | null
  status: AppointmentStatus
  rescheduled_from: string | null
  created_at: string
  updated_at: string
}

export type AppointmentWithPatient = Appointment & {
  patient: Patient
}

export type Notification = {
  id: string
  doctor_id: string
  appointment_id: string | null
  title: string
  body: string
  read: boolean
  sent_at: string
}

export type PushSubscriptionRecord = {
  id: string
  doctor_id: string
  endpoint: string
  p256dh: string
  auth: string
  created_at: string
}

export type ReminderLogRecord = {
  id: string
  appointment_id: string
  sent_at: string
}

export type DailyScheduleLogRecord = {
  id: string
  doctor_id: string
  schedule_date: string
  sent_at: string
}

export type AppointmentFormValues = {
  patient_id: string | null
  patient_name: string
  patient_phone: string
  followup_type: FollowupType
  appointment_date: string
  appointment_time: string
  reminder_days: number
  notes: string
}

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12'
  }
  public: {
    Tables: {
      doctor_profiles: {
        Row: DoctorProfile
        Insert: {
          id: string
          full_name?: string | null
          clinic_name?: string | null
          phone?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          full_name?: string | null
          clinic_name?: string | null
          phone?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      patients: {
        Row: Patient
        Insert: {
          id?: string
          doctor_id: string
          full_name: string
          phone?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          doctor_id?: string
          full_name?: string
          phone?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'patients_doctor_id_fkey'
            columns: ['doctor_id']
            isOneToOne: false
            referencedRelation: 'doctor_profiles'
            referencedColumns: ['id']
          }
        ]
      }
      appointments: {
        Row: Appointment
        Insert: {
          id?: string
          doctor_id: string
          patient_id: string
          followup_number: number
          followup_type?: FollowupType
          appointment_date: string
          appointment_time?: string | null
          reminder_days?: number
          notes?: string | null
          status?: AppointmentStatus
          rescheduled_from?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          doctor_id?: string
          patient_id?: string
          followup_number?: number
          followup_type?: FollowupType
          appointment_date?: string
          appointment_time?: string | null
          reminder_days?: number
          notes?: string | null
          status?: AppointmentStatus
          rescheduled_from?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'appointments_doctor_id_fkey'
            columns: ['doctor_id']
            isOneToOne: false
            referencedRelation: 'doctor_profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appointments_patient_id_fkey'
            columns: ['patient_id']
            isOneToOne: false
            referencedRelation: 'patients'
            referencedColumns: ['id']
          }
        ]
      }
      push_subscriptions: {
        Row: PushSubscriptionRecord
        Insert: {
          id?: string
          doctor_id: string
          endpoint: string
          p256dh: string
          auth: string
          created_at?: string
        }
        Update: {
          id?: string
          doctor_id?: string
          endpoint?: string
          p256dh?: string
          auth?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_doctor_id_fkey'
            columns: ['doctor_id']
            isOneToOne: false
            referencedRelation: 'doctor_profiles'
            referencedColumns: ['id']
          }
        ]
      }
      notifications: {
        Row: Notification
        Insert: {
          id?: string
          doctor_id: string
          appointment_id?: string | null
          title: string
          body: string
          read?: boolean
          sent_at?: string
        }
        Update: {
          id?: string
          doctor_id?: string
          appointment_id?: string | null
          title?: string
          body?: string
          read?: boolean
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notifications_doctor_id_fkey'
            columns: ['doctor_id']
            isOneToOne: false
            referencedRelation: 'doctor_profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notifications_appointment_id_fkey'
            columns: ['appointment_id']
            isOneToOne: false
            referencedRelation: 'appointments'
            referencedColumns: ['id']
          }
        ]
      }
      reminder_log: {
        Row: ReminderLogRecord
        Insert: {
          id?: string
          appointment_id: string
          sent_at?: string
        }
        Update: {
          id?: string
          appointment_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'reminder_log_appointment_id_fkey'
            columns: ['appointment_id']
            isOneToOne: true
            referencedRelation: 'appointments'
            referencedColumns: ['id']
          }
        ]
      }
      daily_schedule_log: {
        Row: DailyScheduleLogRecord
        Insert: {
          id?: string
          doctor_id: string
          schedule_date: string
          sent_at?: string
        }
        Update: {
          id?: string
          doctor_id?: string
          schedule_date?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'daily_schedule_log_doctor_id_fkey'
            columns: ['doctor_id']
            isOneToOne: false
            referencedRelation: 'doctor_profiles'
            referencedColumns: ['id']
          }
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_next_followup_number: {
        Args: { p_patient_id: string }
        Returns: number
      }
      create_appointment_atomic: {
        Args: {
          p_patient_id: string
          p_followup_type?: FollowupType
          p_appointment_date?: string
          p_reminder_days?: number
          p_notes?: string | null
          p_appointment_time?: string | null
        }
        Returns: Appointment[]
      }
    }
    Enums: {
      appointment_status: AppointmentStatus
      followup_type: FollowupType
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
