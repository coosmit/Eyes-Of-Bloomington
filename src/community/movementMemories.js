// Recorded memories (photo markers) near a point, read from the existing journey marker layers.
function describeFeatures(layer, features, attachments) {
  return features.map((feature) => {
    const id = feature.attributes[layer.objectIdField];
    const images = (attachments[id] || []).filter((attachment) => attachment.contentType?.startsWith('image/') && attachment.url);
    const observations = (layer.fields || []).filter((field) =>
      !['oid', 'global-id', 'guid', 'geometry'].includes(field.type)
      && field.name !== layer.objectIdField
      && feature.attributes[field.name] != null
      && feature.attributes[field.name] !== '')
      .map((field) => `${field.alias || field.name}: ${feature.attributes[field.name]}`);
    return { id, images, observations };
  }).filter((memory) => memory.images.length || memory.observations.length);
}

export async function loadNearbyMemories(sources, { x, y, distance }) {
  const settled = await Promise.allSettled(sources.map(async ({ layer, journeyId }) => {
    await layer.load();
    const query = layer.createQuery();
    query.geometry = { type: 'point', x, y, spatialReference: { wkid: 3857 } };
    query.distance = distance;
    query.units = 'meters';
    query.spatialRelationship = 'intersects';
    query.outFields = ['*'];
    query.returnGeometry = false;
    query.num = 20;
    const { features } = await layer.queryFeatures(query);
    if (!features.length) return [];
    const ids = features.map((feature) => feature.attributes[layer.objectIdField]);
    let attachments = {};
    if (layer.capabilities?.data?.supportsAttachment) {
      if (layer.capabilities.operations?.supportsQueryAttachments) {
        attachments = await layer.queryAttachments({ objectIds: ids });
      } else {
        attachments = Object.assign({}, ...await Promise.all(ids.map((id) => layer.queryAttachments({ objectIds: [id] }))));
      }
    }
    return describeFeatures(layer, features, attachments).map((memory) => ({ ...memory, journeyId }));
  }));
  const failed = settled.filter((result) => result.status === 'rejected');
  failed.forEach(({ reason }) => console.error('Unable to read a memory layer near the convergence.', reason));
  if (failed.length && failed.length === settled.length) throw failed[0].reason;
  return settled.filter((result) => result.status === 'fulfilled').flatMap((result) => result.value);
}
