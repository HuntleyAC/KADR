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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_messages: {
        Row: {
          author_id: string | null
          cache_read_tokens: number
          cache_write_tokens: number
          content: string
          cost_usd: number | null
          created_at: string
          display_text: string | null
          id: number
          input_tokens: number
          model: string | null
          order_id: string
          output_tokens: number
          role: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          cache_read_tokens?: number
          cache_write_tokens?: number
          content: string
          cost_usd?: number | null
          created_at?: string
          display_text?: string | null
          id?: never
          input_tokens?: number
          model?: string | null
          order_id: string
          output_tokens?: number
          role: string
        }
        Update: {
          author_id?: string | null
          cache_read_tokens?: number
          cache_write_tokens?: number
          content?: string
          cost_usd?: number | null
          created_at?: string
          display_text?: string | null
          id?: never
          input_tokens?: number
          model?: string | null
          order_id?: string
          output_tokens?: number
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      generations: {
        Row: {
          attempts: number
          batch_id: string
          completed_at: string | null
          cost_usd: number | null
          created_at: string
          created_by: string | null
          error: string | null
          estimate_usd: number
          file_path: string | null
          id: string
          job_id: string | null
          kind: string
          model: string
          order_id: string
          params: NonNullable<Json>
          prompt: string
          scene_number: number
          selected: boolean
          source_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          batch_id: string
          completed_at?: string | null
          cost_usd?: number | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          estimate_usd: number
          file_path?: string | null
          id?: string
          job_id?: string | null
          kind: string
          model: string
          order_id: string
          params?: NonNullable<Json>
          prompt: string
          scene_number: number
          selected?: boolean
          source_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          batch_id?: string
          completed_at?: string | null
          cost_usd?: number | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          estimate_usd?: number
          file_path?: string | null
          id?: string
          job_id?: string | null
          kind?: string
          model?: string
          order_id?: string
          params?: NonNullable<Json>
          prompt?: string
          scene_number?: number
          selected?: boolean
          source_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "generations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generations_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      hero_photos: {
        Row: {
          created_at: string
          hero_id: string
          id: string
          order_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hero_id: string
          id?: string
          order_id: string
          storage_path: string
        }
        Update: {
          created_at?: string
          hero_id?: string
          id?: string
          order_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "hero_photos_hero_id_fkey"
            columns: ["hero_id"]
            isOneToOne: false
            referencedRelation: "heroes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hero_photos_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      heroes: {
        Row: {
          age: number | null
          created_at: string
          id: string
          name: string
          order_id: string
          role: Database["public"]["Enums"]["hero_role"]
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          created_at?: string
          id?: string
          name: string
          order_id: string
          role: Database["public"]["Enums"]["hero_role"]
          sort?: number
          updated_at?: string
        }
        Update: {
          age?: number | null
          created_at?: string
          id?: string
          name?: string
          order_id?: string
          role?: Database["public"]["Enums"]["hero_role"]
          sort?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "heroes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_ai_state: {
        Row: {
          chat_lock_until: string | null
          order_id: string
          prompt_snapshot_at: string | null
          spend_limit_extra_usd: number
          style_name: string | null
          style_template: string | null
          system_prompt: string | null
          thinking_cutoff_id: number | null
          tools_version: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chat_lock_until?: string | null
          order_id: string
          prompt_snapshot_at?: string | null
          spend_limit_extra_usd?: number
          style_name?: string | null
          style_template?: string | null
          system_prompt?: string | null
          thinking_cutoff_id?: number | null
          tools_version?: string | null
          updated_at?: string
        }
        Update: {
          chat_lock_until?: string | null
          order_id?: string
          prompt_snapshot_at?: string | null
          spend_limit_extra_usd?: number
          style_name?: string | null
          style_template?: string | null
          system_prompt?: string | null
          thinking_cutoff_id?: number | null
          tools_version?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_ai_state_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_id: string | null
          comment: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["order_status"] | null
          id: number
          order_id: string
          to_status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          comment?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          order_id: string
          to_status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          actor_id?: string | null
          comment?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          order_id?: string
          to_status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          access_token: string
          consent_data_at: string | null
          consent_showcase: boolean
          contact_email: string | null
          contact_handle: string | null
          contact_messenger: Database["public"]["Enums"]["messenger"] | null
          contact_name: string | null
          contact_phone: string | null
          contact_telegram: string | null
          created_at: string
          delivered_at: string | null
          duration_sec: number | null
          final_video_path: string | null
          id: string
          number: number
          occasion: Database["public"]["Enums"]["occasion"] | null
          occasion_other: string | null
          price_kzt: number | null
          status: Database["public"]["Enums"]["order_status"]
          story: NonNullable<Json>
          style_id: string | null
          text_overlay: boolean
          updated_at: string
          user_id: string
          voiceover: Database["public"]["Enums"]["voiceover"]
        }
        ComputedFields: never
        Insert: {
          access_token?: string
          consent_data_at?: string | null
          consent_showcase?: boolean
          contact_email?: string | null
          contact_handle?: string | null
          contact_messenger?: Database["public"]["Enums"]["messenger"] | null
          contact_name?: string | null
          contact_phone?: string | null
          contact_telegram?: string | null
          created_at?: string
          delivered_at?: string | null
          duration_sec?: number | null
          final_video_path?: string | null
          id?: string
          number?: never
          occasion?: Database["public"]["Enums"]["occasion"] | null
          occasion_other?: string | null
          price_kzt?: number | null
          status?: Database["public"]["Enums"]["order_status"]
          story?: NonNullable<Json>
          style_id?: string | null
          text_overlay?: boolean
          updated_at?: string
          user_id?: string
          voiceover?: Database["public"]["Enums"]["voiceover"]
        }
        Update: {
          access_token?: string
          consent_data_at?: string | null
          consent_showcase?: boolean
          contact_email?: string | null
          contact_handle?: string | null
          contact_messenger?: Database["public"]["Enums"]["messenger"] | null
          contact_name?: string | null
          contact_phone?: string | null
          contact_telegram?: string | null
          created_at?: string
          delivered_at?: string | null
          duration_sec?: number | null
          final_video_path?: string | null
          id?: string
          number?: never
          occasion?: Database["public"]["Enums"]["occasion"] | null
          occasion_other?: string | null
          price_kzt?: number | null
          status?: Database["public"]["Enums"]["order_status"]
          story?: NonNullable<Json>
          style_id?: string | null
          text_overlay?: boolean
          updated_at?: string
          user_id?: string
          voiceover?: Database["public"]["Enums"]["voiceover"]
        }
        Relationships: [
          {
            foreignKeyName: "orders_style_id_fkey"
            columns: ["style_id"]
            isOneToOne: false
            referencedRelation: "styles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_kzt: number
          comment: string | null
          confirmed_by: string | null
          created_at: string
          id: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          amount_kzt: number
          comment?: string | null
          confirmed_by?: string | null
          created_at?: string
          id?: string
          order_id: string
        }
        Update: {
          amount_kzt?: number
          comment?: string | null
          confirmed_by?: string | null
          created_at?: string
          id?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      prices: {
        Row: {
          duration_sec: number
          price_kzt: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          duration_sec: number
          price_kzt: number
          updated_at?: string
        }
        Update: {
          duration_sec?: number
          price_kzt?: number
          updated_at?: string
        }
        Relationships: []
      }
      rate_limit_hits: {
        Row: {
          bucket: string
          created_at: string
          id: number
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          id?: never
          ip_hash: string
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: never
          ip_hash?: string
        }
        Relationships: []
      }
      scenes: {
        Row: {
          created_at: string
          description: string
          hero_ids: string[]
          id: string
          number: number
          order_id: string
          overlay_text: string
          prompt: string
          updated_at: string
          updated_by: string
          voiceover_text: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          hero_ids?: string[]
          id?: string
          number: number
          order_id: string
          overlay_text?: string
          prompt?: string
          updated_at?: string
          updated_by: string
          voiceover_text?: string
        }
        Update: {
          created_at?: string
          description?: string
          hero_ids?: string[]
          id?: string
          number?: number
          order_id?: string
          overlay_text?: string
          prompt?: string
          updated_at?: string
          updated_by?: string
          voiceover_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "scenes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      styles: {
        Row: {
          created_at: string
          description: string
          id: string
          is_active: boolean
          name: string
          prompt_template: string
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          name: string
          prompt_template?: string
          sort?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          name?: string
          prompt_template?: string
          sort?: number
          updated_at?: string
        }
        Relationships: []
      }
      waitlist: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acquire_chat_lock: {
        Args: { p_order_id: string; p_seconds: number }
        Returns: boolean
      }
      claim_generation_download: {
        Args: { p_job_id: string }
        Returns: {
          attempts: number
          batch_id: string
          completed_at: string | null
          cost_usd: number | null
          created_at: string
          created_by: string | null
          error: string | null
          estimate_usd: number
          file_path: string | null
          id: string
          job_id: string | null
          kind: string
          model: string
          order_id: string
          params: NonNullable<Json>
          prompt: string
          scene_number: number
          selected: boolean
          source_id: string | null
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "generations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_generations_to_submit: {
        Args: { p_max_in_flight: number }
        Returns: {
          attempts: number
          batch_id: string
          completed_at: string | null
          cost_usd: number | null
          created_at: string
          created_by: string | null
          error: string | null
          estimate_usd: number
          file_path: string | null
          id: string
          job_id: string | null
          kind: string
          model: string
          order_id: string
          params: NonNullable<Json>
          prompt: string
          scene_number: number
          selected: boolean
          source_id: string | null
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "generations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_generation: {
        Args: { p_file_path: string; p_id: string }
        Returns: boolean
      }
      confirm_payment: {
        Args: {
          p_actor: string
          p_amount_kzt: number
          p_comment?: string
          p_order_id: string
        }
        Returns: {
          access_token: string
          consent_data_at: string | null
          consent_showcase: boolean
          contact_email: string | null
          contact_handle: string | null
          contact_messenger: Database["public"]["Enums"]["messenger"] | null
          contact_name: string | null
          contact_phone: string | null
          contact_telegram: string | null
          created_at: string
          delivered_at: string | null
          duration_sec: number | null
          final_video_path: string | null
          id: string
          number: number
          occasion: Database["public"]["Enums"]["occasion"] | null
          occasion_other: string | null
          price_kzt: number | null
          status: Database["public"]["Enums"]["order_status"]
          story: NonNullable<Json>
          style_id: string | null
          text_overlay: boolean
          updated_at: string
          user_id: string
          voiceover: Database["public"]["Enums"]["voiceover"]
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ensure_prompt_snapshot: {
        Args: {
          p_order_id: string
          p_style_name: string
          p_style_template: string
          p_system_prompt: string
        }
        Returns: {
          style_name: string
          style_template: string
          system_prompt: string
          thinking_cutoff_id: number
        }[]
      }
      order_missing_fields: { Args: { p_order_id: string }; Returns: string[] }
      order_transition_allowed: {
        Args: {
          p_from: Database["public"]["Enums"]["order_status"]
          p_to: Database["public"]["Enums"]["order_status"]
        }
        Returns: boolean
      }
      raise_spend_limit: {
        Args: {
          p_actor: string
          p_comment: string
          p_extra_usd: number
          p_order_id: string
        }
        Returns: number
      }
      rate_limit_take: {
        Args: {
          p_bucket: string
          p_ip_hash: string
          p_limit: number
          p_window: string
        }
        Returns: boolean
      }
      refresh_prompt_snapshot: {
        Args: {
          p_actor: string
          p_comment: string
          p_order_id: string
          p_style_name: string
          p_style_template: string
          p_system_prompt: string
        }
        Returns: boolean
      }
      release_chat_lock: { Args: { p_order_id: string }; Returns: undefined }
      select_generation: { Args: { p_id: string }; Returns: undefined }
      stale_anonymous_drafts: {
        Args: { p_days?: number }
        Returns: {
          order_id: string
          user_id: string
        }[]
      }
      stale_anonymous_users: {
        Args: { p_days?: number }
        Returns: {
          user_id: string
        }[]
      }
      transition_order: {
        Args: {
          p_actor: string
          p_comment?: string
          p_order_id: string
          p_to: Database["public"]["Enums"]["order_status"]
        }
        Returns: {
          access_token: string
          consent_data_at: string | null
          consent_showcase: boolean
          contact_email: string | null
          contact_handle: string | null
          contact_messenger: Database["public"]["Enums"]["messenger"] | null
          contact_name: string | null
          contact_phone: string | null
          contact_telegram: string | null
          created_at: string
          delivered_at: string | null
          duration_sec: number | null
          final_video_path: string | null
          id: string
          number: number
          occasion: Database["public"]["Enums"]["occasion"] | null
          occasion_other: string | null
          price_kzt: number | null
          status: Database["public"]["Enums"]["order_status"]
          story: NonNullable<Json>
          style_id: string | null
          text_overlay: boolean
          updated_at: string
          user_id: string
          voiceover: Database["public"]["Enums"]["voiceover"]
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      hero_role:
        | "me"
        | "partner"
        | "child"
        | "parent"
        | "grandparent"
        | "sibling"
        | "friend"
        | "pet"
        | "other"
      messenger: "telegram" | "whatsapp"
      occasion: "birthday" | "anniversary" | "wedding" | "family" | "other"
      order_status:
        | "draft"
        | "awaiting_payment"
        | "paid"
        | "scripting"
        | "in_production"
        | "delivered"
        | "cancelled"
      voiceover: "none" | "ru" | "kk"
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
      hero_role: [
        "me",
        "partner",
        "child",
        "parent",
        "grandparent",
        "sibling",
        "friend",
        "pet",
        "other",
      ],
      messenger: ["telegram", "whatsapp"],
      occasion: ["birthday", "anniversary", "wedding", "family", "other"],
      order_status: [
        "draft",
        "awaiting_payment",
        "paid",
        "scripting",
        "in_production",
        "delivered",
        "cancelled",
      ],
      voiceover: ["none", "ru", "kk"],
    },
  },
} as const
