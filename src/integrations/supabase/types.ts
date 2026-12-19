export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      applicants: {
        Row: {
          approved_at: string | null
          arrival_date: string | null
          audience_size: string | null
          booking_token: string
          city_country: string | null
          commission_pct: number | null
          creator_code: string | null
          creator_id: string | null
          creator_type: string | null
          dates_requested: string | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          email: string
          flow: string
          followers_fetch_status: string | null
          followers_fetched_at: string | null
          full_name: string
          guest_discount_pct: number | null
          id: string
          instagram_followers: string | null
          notes: string | null
          org_name: string | null
          partner_category: string | null
          partner_contact_name: string | null
          partner_contact_role: string | null
          partner_owner: string | null
          partner_regions: string | null
          planned_hostels: string[] | null
          posts_fetch_status: string | null
          posts_fetched_at: string | null
          primary_social_link: string
          promotion_channels: string[] | null
          secondary_social_link: string | null
          status: string
          submitted_at: string
          tiktok_followers: string | null
          tiktok_link: string | null
          visiting_hostel: boolean | null
          website: string | null
          whatsapp_number: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          arrival_date?: string | null
          audience_size?: string | null
          booking_token?: string
          city_country?: string | null
          commission_pct?: number | null
          creator_code?: string | null
          creator_id?: string | null
          creator_type?: string | null
          dates_requested?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          email: string
          flow?: string
          followers_fetch_status?: string | null
          followers_fetched_at?: string | null
          full_name: string
          guest_discount_pct?: number | null
          id?: string
          instagram_followers?: string | null
          notes?: string | null
          org_name?: string | null
          partner_category?: string | null
          partner_contact_name?: string | null
          partner_contact_role?: string | null
          partner_owner?: string | null
          partner_regions?: string | null
          planned_hostels?: string[] | null
          posts_fetch_status?: string | null
          posts_fetched_at?: string | null
          primary_social_link?: string
          promotion_channels?: string[] | null
          secondary_social_link?: string | null
          status?: string
          submitted_at?: string
          tiktok_followers?: string | null
          tiktok_link?: string | null
          visiting_hostel?: boolean | null
          website?: string | null
          whatsapp_number: string
        }
        Update: {
          approved_at?: string | null
          arrival_date?: string | null
          audience_size?: string | null
          booking_token?: string
          city_country?: string | null
          commission_pct?: number | null
          creator_code?: string | null
          creator_id?: string | null
          creator_type?: string | null
          dates_requested?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          email?: string
          flow?: string
          followers_fetch_status?: string | null
          followers_fetched_at?: string | null
          full_name?: string
          guest_discount_pct?: number | null
          id?: string
          instagram_followers?: string | null
          notes?: string | null
          org_name?: string | null
          partner_category?: string | null
          partner_contact_name?: string | null
          partner_contact_role?: string | null
          partner_owner?: string | null
          partner_regions?: string | null
          planned_hostels?: string[] | null
          posts_fetch_status?: string | null
          posts_fetched_at?: string | null
          primary_social_link?: string
          promotion_channels?: string[] | null
          secondary_social_link?: string | null
          status?: string
          submitted_at?: string
          tiktok_followers?: string | null
          tiktok_link?: string | null
          visiting_hostel?: boolean | null
          website?: string | null
          whatsapp_number?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          activity_perk: string | null
          activity_product_id: string | null
          added_by: string | null
          applicant_id: string
          approved_at: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          check_in: string
          check_out: string
          confirmed_at: string | null
          creator_email: string | null
          creator_id: string | null
          creator_name: string | null
          cs_notified_at: string | null
          fnb_amount: string | null
          fnb_perk: string | null
          gm_email: string | null
          id: string
          nights: number
          other_requests: string | null
          parent_booking_id: string | null
          property: string
          reference_code: string | null
          reminder_48h_sent_at: string | null
          reminder_sent_at: string | null
          review_note: string | null
          room_quantity: number
          room_type: string | null
          status: string
          submitted_at: string
          thank_you_sent_at: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          activity_perk?: string | null
          activity_product_id?: string | null
          added_by?: string | null
          applicant_id: string
          approved_at?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          check_in: string
          check_out: string
          confirmed_at?: string | null
          creator_email?: string | null
          creator_id?: string | null
          creator_name?: string | null
          cs_notified_at?: string | null
          fnb_amount?: string | null
          fnb_perk?: string | null
          gm_email?: string | null
          id?: string
          nights: number
          other_requests?: string | null
          parent_booking_id?: string | null
          property: string
          reference_code?: string | null
          reminder_48h_sent_at?: string | null
          reminder_sent_at?: string | null
          review_note?: string | null
          room_quantity?: number
          room_type?: string | null
          status?: string
          submitted_at?: string
          thank_you_sent_at?: string | null
          type?: string
        }
        Update: {
          activity_perk?: string | null
          activity_product_id?: string | null
          added_by?: string | null
          applicant_id?: string
          approved_at?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          check_in?: string
          check_out?: string
          confirmed_at?: string | null
          creator_email?: string | null
          creator_id?: string | null
          creator_name?: string | null
          cs_notified_at?: string | null
          fnb_amount?: string | null
          fnb_perk?: string | null
          gm_email?: string | null
          id?: string
          nights?: number
          other_requests?: string | null
          parent_booking_id?: string | null
          property?: string
          reference_code?: string | null
          reminder_48h_sent_at?: string | null
          reminder_sent_at?: string | null
          review_note?: string | null
          room_quantity?: number
          room_type?: string | null
          status?: string
          submitted_at?: string
          thank_you_sent_at?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "applicants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_parent_booking_id_fkey"
            columns: ["parent_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      code_checkins: {
        Row: {
          applicant_id: string | null
          code: string
          creator_email: string
          creator_name: string | null
          error: string | null
          id: string
          sent_at: string
          sent_by: string | null
          status: string
          trigger: string
          window_end: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          applicant_id?: string | null
          code: string
          creator_email: string
          creator_name?: string | null
          error?: string | null
          id?: string
          sent_at?: string
          sent_by?: string | null
          status?: string
          trigger?: string
          window_end: string
          window_start: string
        }
        Update: {
          applicant_id?: string | null
          code?: string
          creator_email?: string
          creator_name?: string | null
          error?: string | null
          id?: string
          sent_at?: string
          sent_by?: string | null
          status?: string
          trigger?: string
          window_end?: string
          window_start?: string
        }
        Relationships: []
      }
      code_revenue_snapshots: {
        Row: {
          bookings: number
          captured_at: string
          code: string
          period: string
          revenue: number
        }
        ComputedFields: never
        Insert: {
          bookings?: number
          captured_at?: string
          code: string
          period: string
          revenue?: number
        }
        Update: {
          bookings?: number
          captured_at?: string
          code?: string
          period?: string
          revenue?: number
        }
        Relationships: []
      }
      confirmation_recipients: {
        Row: {
          active: boolean
          copy_as: string
          created_at: string
          email: string
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          copy_as?: string
          created_at?: string
          email: string
          id?: string
          note?: string | null
        }
        Update: {
          active?: boolean
          copy_as?: string
          created_at?: string
          email?: string
          id?: string
          note?: string | null
        }
        Relationships: []
      }
      creator_codes: {
        Row: {
          active: boolean
          allin_eligible: boolean
          applicant_id: string | null
          code: string
          created_at: string
          creator_email: string | null
          creator_id: string | null
          creator_name: string | null
          deactivated_at: string | null
          deactivated_reason: string | null
          id: string
          method: string | null
          social_handle: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          allin_eligible?: boolean
          applicant_id?: string | null
          code: string
          created_at?: string
          creator_email?: string | null
          creator_id?: string | null
          creator_name?: string | null
          deactivated_at?: string | null
          deactivated_reason?: string | null
          id?: string
          method?: string | null
          social_handle?: string | null
        }
        Update: {
          active?: boolean
          allin_eligible?: boolean
          applicant_id?: string | null
          code?: string
          created_at?: string
          creator_email?: string | null
          creator_id?: string | null
          creator_name?: string | null
          deactivated_at?: string | null
          deactivated_reason?: string | null
          id?: string
          method?: string | null
          social_handle?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_codes_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "applicants"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_posts: {
        Row: {
          applicant_id: string | null
          caption: string | null
          comments: number | null
          fetched_at: string
          id: string
          likes: number | null
          mentions_brand: boolean
          platform: string
          post_id: string
          post_url: string | null
          posted_at: string | null
          views: number | null
        }
        ComputedFields: never
        Insert: {
          applicant_id?: string | null
          caption?: string | null
          comments?: number | null
          fetched_at?: string
          id?: string
          likes?: number | null
          mentions_brand?: boolean
          platform: string
          post_id: string
          post_url?: string | null
          posted_at?: string | null
          views?: number | null
        }
        Update: {
          applicant_id?: string | null
          caption?: string | null
          comments?: number | null
          fetched_at?: string
          id?: string
          likes?: number | null
          mentions_brand?: boolean
          platform?: string
          post_id?: string
          post_url?: string | null
          posted_at?: string | null
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_posts_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "applicants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          html: string | null
          id: string
          metadata: Json | null
          recipient_email: string
          status: string
          subject: string | null
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          html?: string | null
          id?: string
          metadata?: Json | null
          recipient_email: string
          status?: string
          subject?: string | null
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          html?: string | null
          id?: string
          metadata?: Json | null
          recipient_email?: string
          status?: string
          subject?: string | null
          template_name?: string
        }
        Relationships: []
      }
      finance_contacts: {
        Row: {
          active: boolean
          country: string
          created_at: string
          email: string
          full_name: string | null
          id: string
          job_title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          country: string
          created_at?: string
          email: string
          full_name?: string | null
          id?: string
          job_title?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          country?: string
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          job_title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      inbound_emails: {
        Row: {
          applicant_id: string | null
          body_html: string | null
          body_text: string | null
          from_email: string
          from_name: string | null
          id: string
          in_reply_to: string | null
          message_id: string | null
          raw: Json | null
          received_at: string
          resend_email_id: string | null
          subject: string | null
          to_email: string | null
        }
        ComputedFields: never
        Insert: {
          applicant_id?: string | null
          body_html?: string | null
          body_text?: string | null
          from_email: string
          from_name?: string | null
          id?: string
          in_reply_to?: string | null
          message_id?: string | null
          raw?: Json | null
          received_at?: string
          resend_email_id?: string | null
          subject?: string | null
          to_email?: string | null
        }
        Update: {
          applicant_id?: string | null
          body_html?: string | null
          body_text?: string | null
          from_email?: string
          from_name?: string | null
          id?: string
          in_reply_to?: string | null
          message_id?: string | null
          raw?: Json | null
          received_at?: string
          resend_email_id?: string | null
          subject?: string | null
          to_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inbound_emails_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "applicants"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_keys: {
        Row: {
          created_at: string
          key_sha256: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key_sha256: string
          name: string
        }
        Update: {
          created_at?: string
          key_sha256?: string
          name?: string
        }
        Relationships: []
      }
      partner_invites: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          revoked_at: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          revoked_at?: string | null
          token: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          country: string
          created_at: string
          excluded_from_booking: boolean
          gm_cc_extra: string | null
          gm_email: string | null
          gm_name: string | null
          gm_synced_at: string | null
          google_review_url: string | null
          id: string
          is_active: boolean
          location: string
          region: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          country: string
          created_at?: string
          excluded_from_booking?: boolean
          gm_cc_extra?: string | null
          gm_email?: string | null
          gm_name?: string | null
          gm_synced_at?: string | null
          google_review_url?: string | null
          id?: string
          is_active?: boolean
          location: string
          region?: string | null
          sort_order?: number
        }
        Update: {
          country?: string
          created_at?: string
          excluded_from_booking?: boolean
          gm_cc_extra?: string | null
          gm_email?: string | null
          gm_name?: string | null
          gm_synced_at?: string | null
          google_review_url?: string | null
          id?: string
          is_active?: boolean
          location?: string
          region?: string | null
          sort_order?: number
        }
        Relationships: []
      }
      status_log: {
        Row: {
          applicant_id: string
          changed_at: string
          changed_by: string | null
          from_status: string | null
          id: string
          note: string | null
          to_status: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: string
          note?: string | null
          to_status: string
        }
        Update: {
          applicant_id?: string
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: string
          note?: string | null
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "status_log_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "applicants"
            referencedColumns: ["id"]
          },
        ]
      }
      takeover_applicants: {
        Row: {
          email: string
          full_name: string
          id: string
          instagram: string | null
          other_socials: string | null
          screenshot_url: string | null
          sold_before: string | null
          status: string
          submitted_at: string
          tiktok: string | null
          when_period: string
          where_country: string
        }
        ComputedFields: never
        Insert: {
          email: string
          full_name: string
          id?: string
          instagram?: string | null
          other_socials?: string | null
          screenshot_url?: string | null
          sold_before?: string | null
          status?: string
          submitted_at?: string
          tiktok?: string | null
          when_period: string
          where_country: string
        }
        Update: {
          email?: string
          full_name?: string
          id?: string
          instagram?: string | null
          other_socials?: string | null
          screenshot_url?: string | null
          sold_before?: string | null
          status?: string
          submitted_at?: string
          tiktok?: string | null
          when_period?: string
          where_country?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      approved_creators_for_discount: {
        Row: {
          approved_at: string | null
          creator_id: string | null
          email: string | null
          full_name: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          creator_id?: string | null
          email?: string | null
          full_name?: string | null
          status?: never
        }
        Update: {
          approved_at?: string | null
          creator_id?: string | null
          email?: string | null
          full_name?: string | null
          status?: never
        }
        Relationships: []
      }
    }
    Functions: {
      get_cron_secret: { Args: Record<PropertyKey, never>; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      next_creator_id: { Args: Record<PropertyKey, never>; Returns: string }
    }
    Enums: {
      app_role: "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin"],
    },
  },
} as const
