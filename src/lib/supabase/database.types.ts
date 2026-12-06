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
          consent_data_at: string | null
          consent_showcase: boolean
          contact_email: string | null
          contact_handle: string | null
          contact_messenger: Database["public"]["Enums"]["messenger"] | null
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
          consent_data_at?: string | null
          consent_showcase?: boolean
          contact_email?: string | null
          contact_handle?: string | null
          contact_messenger?: Database["public"]["Enums"]["messenger"] | null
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
          consent_data_at?: string | null
          consent_showcase?: boolean
          contact_email?: string | null
          contact_handle?: string | null
          contact_messenger?: Database["public"]["Enums"]["messenger"] | null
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
      confirm_payment: {
        Args: {
          p_actor: string
          p_amount_kzt: number
          p_comment?: string
          p_order_id: string
        }
        Returns: {
          consent_data_at: string | null
          consent_showcase: boolean
          contact_email: string | null
          contact_handle: string | null
          contact_messenger: Database["public"]["Enums"]["messenger"] | null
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
      order_missing_fields: { Args: { p_order_id: string }; Returns: string[] }
      order_transition_allowed: {
        Args: {
          p_from: Database["public"]["Enums"]["order_status"]
          p_to: Database["public"]["Enums"]["order_status"]
        }
        Returns: boolean
      }
      transition_order: {
        Args: {
          p_actor: string
          p_comment?: string
          p_order_id: string
          p_to: Database["public"]["Enums"]["order_status"]
        }
        Returns: {
          consent_data_at: string | null
          consent_showcase: boolean
          contact_email: string | null
          contact_handle: string | null
          contact_messenger: Database["public"]["Enums"]["messenger"] | null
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
