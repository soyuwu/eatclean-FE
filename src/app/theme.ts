import type { ThemeConfig } from 'antd'

export const eatcleanTheme: ThemeConfig = {
  token: {
    colorPrimary: '#006B2C',
    colorPrimaryHover: '#005723',
    colorPrimaryActive: '#004B1F',
    colorPrimaryBg: '#E7F6EC',
    colorPrimaryBgHover: '#D6EFE0',
    colorPrimaryBorder: '#9ED6B2',

    colorLink: '#006B2C',
    colorLinkHover: '#005723',
    colorLinkActive: '#004B1F',

    colorSuccess: '#13723A',
    colorSuccessBg: '#DCFCE7',
    colorWarning: '#B26A00',
    colorWarningBg: '#FEF3C7',
    colorError: '#C62828',
    colorErrorBg: '#FEE2E2',
    colorInfo: '#006B2C',
    colorInfoBg: '#E7F6EC',

    colorBgLayout: '#F7F9FB',
    colorBgContainer: '#FFFFFF',
    colorBgElevated: '#FFFFFF',
    colorFillAlter: '#F2F4F6',

    colorText: '#191C1E',
    colorTextSecondary: '#5F6B5E',
    colorTextTertiary: '#5F6B5E',
    colorTextQuaternary: '#9AA599',
    colorTextDisabled: '#9AA599',

    colorBorder: '#D5DDD3',
    colorBorderSecondary: '#E6ECE5',

    fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    fontSize: 14,
    lineHeight: 1.5715,

    borderRadius: 10,
    borderRadiusSM: 8,
    borderRadiusLG: 16,

    controlHeight: 40,
    controlHeightLG: 44,
    controlHeightSM: 32,

    boxShadow: '0 4px 20px -2px rgba(23, 163, 74, 0.06), 0 2px 6px -1px rgba(15, 23, 41, 0.05)',
    boxShadowSecondary: '0 2px 8px rgba(0, 107, 44, 0.06)',
  },
  components: {
    Button: {
      borderRadius: 10,
      borderRadiusLG: 10,
      controlHeight: 40,
      controlHeightLG: 44,
      primaryShadow: 'none',
      defaultBorderColor: '#D5DDD3',
      defaultColor: '#191C1E',
    },
    Input: {
      borderRadius: 10,
      activeBorderColor: '#006B2C',
      hoverBorderColor: '#006B2C',
      activeShadow: '0 0 0 2px rgba(0, 107, 44, 0.12)',
    },
    InputNumber: {
      borderRadius: 10,
      activeBorderColor: '#006B2C',
      hoverBorderColor: '#006B2C',
    },
    Select: {
      borderRadius: 10,
      optionSelectedBg: '#E7F6EC',
      optionSelectedColor: '#006B2C',
    },
    DatePicker: {
      borderRadius: 10,
      activeBorderColor: '#006B2C',
      hoverBorderColor: '#006B2C',
    },
    Card: {
      borderRadiusLG: 16,
      paddingLG: 20,
    },
    Modal: {
      borderRadiusLG: 16,
    },
    Drawer: {
      paddingLG: 20,
    },
    Menu: {
      itemBorderRadius: 10,
      itemSelectedBg: '#E7F6EC',
      itemSelectedColor: '#006B2C',
      itemHoverBg: '#F2F4F6',
      itemHoverColor: '#191C1E',
      itemColor: '#3E4A3D',
      groupTitleColor: '#5F6B5E',
    },
    Tabs: {
      inkBarColor: '#006B2C',
      itemActiveColor: '#006B2C',
      itemSelectedColor: '#006B2C',
      itemHoverColor: '#005723',
    },
    Tag: {
      borderRadiusSM: 999,
    },
  },
}
