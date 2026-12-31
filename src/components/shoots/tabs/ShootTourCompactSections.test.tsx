import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShootTourPropertySection } from './ShootTourPropertySection';
import { ShootTourSettingsSection } from './ShootTourSettingsSection';

afterEach(cleanup);

describe('compact Tours sections', () => {
  it('shows property details once in a dense expandable layout', () => {
    const setPropertyStatus = vi.fn();
    const saveShootField = vi.fn();
    const propertyEditor = (
      <ShootTourPropertySection
        showPropertyInfo
        open
        onOpenChange={vi.fn()}
        listingType="for_sale"
        propertyStatus="available"
        setPropertyStatus={setPropertyStatus}
        canEditPropertyInfo
        canEditPropertyType
        propertyType="Multi-Family Residential"
        savedPropertyType="Multi-Family Residential"
        setPropertyType={vi.fn()}
        isSavingPropertyStatus={false}
        setIsSavingPropertyStatus={vi.fn()}
        propertyBedrooms="3"
        setPropertyBedrooms={vi.fn()}
        propertyBathrooms="2.5"
        setPropertyBathrooms={vi.fn()}
        propertySqft="1850"
        setPropertySqft={vi.fn()}
        isSavingPropertyDetails={false}
        propertyDescription="Bright and inviting home."
        setPropertyDescription={vi.fn()}
        isGeneratingDescription={false}
        isSavingDescription={false}
        propertyMls="R123456"
        setPropertyMls={vi.fn()}
        propertyPrice="$725,000"
        setPropertyPrice={vi.fn()}
        propertyLotSize="0.25 acre"
        setPropertyLotSize={vi.fn()}
        sourcePropertyDescription=""
        saveShootField={saveShootField}
        savePropertyDetails={vi.fn(async () => undefined)}
        savePropertyField={vi.fn(async () => true)}
        handleGenerateDescription={vi.fn(async () => undefined)}
        handleSaveDescription={vi.fn(async () => undefined)}
      />
    );
    const { rerender } = render(propertyEditor);

    const section = screen.getByTestId('property-information-section');
    const header = screen.getByRole('button', { name: /Property Information/i });

    expect(section).toHaveClass('overflow-hidden', 'rounded-lg');
    expect(header).toHaveClass('min-h-[58px]');
    expect(screen.getByText('3 bd · 2 and half ba · 1,850 sqft')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Property type' })).toHaveValue('Multi-Family Residential');
    expect(screen.getAllByText('Beds')).toHaveLength(1);
    expect(screen.getByLabelText('Beds')).toHaveClass('h-8');
    expect(screen.getByLabelText('MLS number')).toHaveClass('h-8');
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveClass('min-h-[88px]');
    expect(screen.getByRole('button', { name: 'Save details' })).toHaveClass('h-8');
    const statuses = within(screen.getByRole('group', { name: 'Listing status' }));
    expect(statuses.getByRole('button', { name: 'Current', pressed: true })).toBeEnabled();
    fireEvent.click(statuses.getByRole('button', { name: 'Pending', pressed: false }));
    expect(setPropertyStatus).toHaveBeenCalledWith('pending');
    expect(saveShootField).toHaveBeenCalledWith('property_status', 'pending', expect.any(Function));
    rerender(React.cloneElement(propertyEditor, { propertyStatus: 'pending' }));
    expect(statuses.getByRole('button', { name: 'Pending', pressed: true })).toBeEnabled();
    expect(statuses.getByRole('button', { name: 'Current', pressed: false })).toBeEnabled();
    rerender(React.cloneElement(propertyEditor, { open: false }));
    expect(header).toHaveTextContent('Multi-Family Residential');
    rerender(React.cloneElement(propertyEditor, { canEditPropertyType: false }));
    expect(screen.queryByRole('combobox', { name: 'Property type' })).not.toBeInTheDocument();
    expect(screen.getByText('Multi-Family Residential')).toBeVisible();
  });

  it('keeps advanced embed controls collapsed inside compact tour settings', () => {
    render(
      <ShootTourSettingsSection
        open
        onOpenChange={vi.fn()}
        tourStyle="default"
        setTourStyle={vi.fn()}
        saveTourStyle={vi.fn()}
        isSavingTourStyle={false}
        tourPalette="repro"
        setTourPalette={vi.fn()}
        saveTourPalette={vi.fn()}
        isSavingTourPalette={false}
        embeds={[{
          id: 'embed-1',
          title: 'Neighbourhood map',
          branded: 'https://example.com/map',
          mls: '',
        }]}
        embedForm={{ title: '', branded: '', mls: '' }}
        setEmbedForm={vi.fn()}
        editingEmbedId={null}
        featuredEmbedId="embed-1"
        setFeaturedEmbedId={vi.fn()}
        savingEmbeds={false}
        handleSaveEmbed={vi.fn()}
        handleEditEmbed={vi.fn()}
        handleDeleteEmbed={vi.fn()}
        persistEmbeds={vi.fn()}
        isEmbedHtml={(value) => value.trim().startsWith('<')}
        tourSettings={{
          header_position: 'center',
          tour_version: 'standard',
          realtor_info: '',
          realtor_client_id: '',
          autoplay: false,
          show_garage: true,
        }}
        updateTourSetting={vi.fn()}
        isSavingTourSettings={false}
        realtorPicker={<div data-testid="realtor-picker">Realtor picker</div>}
        isAdmin
      />,
    );

    const section = screen.getByTestId('tour-settings-section');
    const header = screen.getByRole('button', { name: /Tour Settings/i });

    expect(section).toHaveClass('overflow-hidden', 'rounded-lg');
    expect(header).toHaveClass('min-h-[58px]');
    expect(screen.getByText('Default · Repro · Center header · Standard')).toBeInTheDocument();
    expect(screen.getByLabelText('Tour style')).toHaveClass('h-8');
    expect(screen.getByLabelText('Header position')).toHaveClass('h-8');
    expect(screen.getByLabelText('Tour version')).toHaveClass('h-8');
    expect(screen.getByRole('switch', { name: 'Autoplay tour videos' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Show garage information' })).toBeChecked();
    expect(screen.queryByLabelText('Embed title')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Embeds/i }));

    expect(screen.getByLabelText('Embed title')).toBeInTheDocument();
    expect(screen.getAllByText('Neighbourhood map')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Add embed' })).toHaveClass('h-8');
  });

  it('shows clients only the realtor picker, never disabled staff controls', () => {
    render(
      <ShootTourSettingsSection
        open
        onOpenChange={vi.fn()}
        tourStyle="default"
        setTourStyle={vi.fn()}
        saveTourStyle={vi.fn()}
        isSavingTourStyle={false}
        tourPalette="repro"
        setTourPalette={vi.fn()}
        saveTourPalette={vi.fn()}
        isSavingTourPalette={false}
        embeds={[]}
        embedForm={{ title: '', branded: '', mls: '' }}
        setEmbedForm={vi.fn()}
        editingEmbedId={null}
        featuredEmbedId=""
        setFeaturedEmbedId={vi.fn()}
        savingEmbeds={false}
        handleSaveEmbed={vi.fn()}
        handleEditEmbed={vi.fn()}
        handleDeleteEmbed={vi.fn()}
        persistEmbeds={vi.fn()}
        isEmbedHtml={() => false}
        tourSettings={{
          header_position: 'center',
          tour_version: 'standard',
          realtor_info: '',
          realtor_client_id: '',
          autoplay: false,
          show_garage: true,
        }}
        updateTourSetting={vi.fn()}
        isSavingTourSettings={false}
        realtorPicker={<div data-testid="realtor-picker">Realtor picker</div>}
        isAdmin={false}
        realtorOnly
      />,
    );

    expect(screen.getByRole('button', { name: /Tour Settings/i })).toBeInTheDocument();
    expect(screen.getByText(/whose branding and contact details/i)).toBeInTheDocument();
    expect(screen.getByTestId('realtor-picker')).toBeInTheDocument();
    expect(screen.queryByLabelText('Tour style')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Header position')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Embeds/i })).not.toBeInTheDocument();
  });
});
