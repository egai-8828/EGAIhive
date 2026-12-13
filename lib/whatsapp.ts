export interface OtpDispatchResult {
  deliveryMode: 'whatsapp_cloud' | 'demo';
  demoOtp?: string;
  notice: string;
}

export async function dispatchWhatsAppOtp(
  phoneE164: string,
  otpCode: string
): Promise<OtpDispatchResult> {
  const token = process.env.WHATSAPP_CLOUD_API_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || 'egai_hive_otp';

  if (!token || !phoneNumberId) {
    return {
      deliveryMode: 'demo',
      demoOtp: otpCode,
      notice:
        'Development / Demo Mode: Meta WhatsApp Cloud API credentials are not configured, so no real WhatsApp message was sent. Use the preview code shown below.',
    };
  }

  try {
    const recipient = phoneE164.replace(/^\+/, '');
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'en_US' },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: otpCode }],
              },
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: otpCode }],
              },
            ],
          },
        }),
      }
    );

    if (!res.ok) {
      throw new Error(`WhatsApp Cloud API responded with ${res.status}`);
    }

    return {
      deliveryMode: 'whatsapp_cloud',
      notice: 'A 6-digit verification code has been sent to your WhatsApp number.',
    };
  } catch (err) {
    throw new Error(
      err instanceof Error
        ? `Failed to send WhatsApp verification code: ${err.message}`
        : 'Failed to send WhatsApp verification code.'
    );
  }
}
